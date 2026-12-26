// The window a pill lives in, and the pointer on it: always on top, never takes the keyboard. It keeps one size, see-through
// around the pill (clicks there reach whatever is underneath), so the pill can grow and shrink without the window moving.
// Needs: ChatStore (Chats.swift), PillFace and PillLayout (PillView.swift), Camera, Spaces and FullScreen (FullScreen.swift).
// Gives: PillPanel, one for the desktops and one for the full-screen Spaces.
import SwiftUI
import Combine

@MainActor final class PillState: ObservableObject {
    @Published var mode = PillMode.pill
    /// Tucked away, with the pointer on it.
    @Published var isPeeking = false
    @Published var spot = Spot.bar
    @Published var top: CGFloat = 2
    /// How far the window reaches past the screen's top edge (see PillPanel.over).
    @Published var over: CGFloat = 0
    /// The most height the list may take, and how far its chats are scrolled.
    @Published var room: CGFloat = .infinity
    @Published var scroll: CGFloat = 0
    var layout: PillLayout { PillLayout(chats, spot, room: room) }
    /// Nudge was pressed a moment ago: the hand is a tick, as PulseWise's own button reads "Nudged" for 4 s.
    @Published var isNudged = false
    /// The last chats shown: kept while the pill fades out, so it doesn't go blank first.
    @Published var chats: [Chat] = []
}

struct PillRoot: View {
    @ObservedObject var store: ChatStore
    @ObservedObject var state: PillState
    let setTucked: (Bool) -> Void
    var body: some View {
        PillFace(chats: state.chats, now: store.now, spot: state.spot, mode: state.mode, top: state.top, side: PillPanel.side,
                 setTucked: setTucked, isNudged: state.isNudged, nudge: {
                     let working = state.chats.filter(\.isNudgeable), ready = working.filter { $0.canNudge == true }
                     // No PulseWise that can be nudged from here yet: open the chat, where its own Nudge is a press away.
                     guard !ready.isEmpty else { return working.first(where: \.canOpen).map(openChat) ?? () }
                     guard !state.isNudged else { return }
                     ready.forEach(store.nudge)
                     state.isNudged = true
                     DispatchQueue.main.asyncAfter(deadline: .now() + 4) { state.isNudged = false }
                 }, room: state.room, scroll: state.scroll, over: state.over,
                 open: state.mode == .list ? 1 : 0, tucked: state.mode == .tab ? 1 : 0, peek: state.isPeeking ? 1 : 0)
    }
}

extension CGRect {
    /// `contains` leaves out the top and right edges, and the top one is where macOS says the pointer is when it is pushed all the
    /// way up.
    func holds(_ p: CGPoint) -> Bool { p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY }
}

final class PillHost: NSHostingView<PillRoot> {
    var onScroll: ((CGFloat, Bool) -> Void)?
    /// A touchpad says how far in points, a wheel in lines.
    override func scrollWheel(with event: NSEvent) {
        let isPrecise = event.hasPreciseScrollingDeltas
        onScroll?(isPrecise ? event.scrollingDeltaY : event.scrollingDeltaY * 24, isPrecise)
    }
    var onHover: ((Bool) -> Void)?
    var menuMaker: (() -> NSMenu)?
    private var area: NSTrackingArea?
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func menu(for event: NSEvent) -> NSMenu? { menuMaker?() }

    /// Watches the pointer over the pill itself (in screen coordinates), not the see-through window round it.
    func watch(_ rect: CGRect) {
        guard let window else { return }
        let here = convert(window.convertFromScreen(rect), from: nil)
        if let area { if area.rect == here { return }; removeTrackingArea(area) }
        var options: NSTrackingArea.Options = [.mouseEnteredAndExited, .activeAlways]
        if rect.holds(NSEvent.mouseLocation) { options.insert(.assumeInside) }
        let new = NSTrackingArea(rect: here, options: options, owner: self)
        addTrackingArea(new)
        area = new
    }
    override func mouseEntered(with event: NSEvent) {
        if event.trackingArea === area { onHover?(true) } else { super.mouseEntered(with: event) }
    }
    override func mouseExited(with event: NSEvent) {
        if event.trackingArea === area { onHover?(false) } else { super.mouseExited(with: event) }
    }
}

/// A panel that stays where it is put: macOS would push one below the menu bar's level down out of the bar's way.
final class FreePanel: NSPanel {
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }
}

@MainActor final class PillPanel {
    /// One pill lives on the desktops and one in the full-screen Spaces, each always in its place, so neither has to come
    /// after a switch. Round a camera, or where macOS won't have it so, the desktop's is the only one.
    enum Home { case desktops, fullScreen }
    private static var all: [PillPanel] = []

    /// The pill's distance from the side of the screen in the corner.
    static let side: CGFloat = 8

    /// How far the window, and the tab drawn in it, reach past the top of the screen. A pointer pushed all the way up is on the
    /// screen's very edge; with the window ending there too, macOS sometimes gave a press on it to whatever was underneath.
    /// None where another screen sits on top: the tab would show on that one, and the pointer goes on up to it anyway.
    static func over(_ screen: CGRect, _ others: [CGRect]) -> CGFloat {
        others.contains { abs($0.minY - screen.maxY) < 1 && $0.minX < screen.maxX && $0.maxX > screen.minX } ? 0 : 4
    }

    private let home: Home
    private let store: ChatStore
    private let state = PillState()
    private let panel: NSPanel
    private let host: PillHost
    private var watching: Set<AnyCancellable> = []
    private var pending: DispatchWorkItem?
    private var isUp = false
    private var ticks = 0
    /// The checks since it was put up, until it is surely in its own Spaces and shows: macOS opens a window in the one on screen.
    private var unsettled: Int?
    /// Since when the full-screen pill is clear, as its Space may be closing (see init).
    private var clearSince: Date?
    var isEnabled = true { didSet { refresh() } }

    init(store: ChatStore, home: Home, menu: @escaping () -> NSMenu) {
        self.store = store
        self.home = home
        panel = FreePanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        var tuck: (Bool) -> Void = { _ in }
        host = PillHost(rootView: PillRoot(store: store, state: state, setTucked: { tuck($0) }))
        host.sizingOptions = []
        host.menuMaker = menu
        panel.contentView = host
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.hidesOnDeactivate = false
        panel.isReleasedWhenClosed = false
        tuck = { [weak self] in self?.setTucked($0) }
        host.onHover = { [weak self] in self?.hover($0) }
        host.onScroll = { [weak self] in self?.scroll($0, isPrecise: $1) }
        store.$chats.map { _ in }.merge(with: store.$inView.map { _ in })
            .receive(on: DispatchQueue.main).sink { [weak self] in self?.refresh() }.store(in: &watching)
        NotificationCenter.default.publisher(for: NSApplication.didChangeScreenParametersNotification)
            .receive(on: DispatchQueue.main).sink { [weak self] _ in self?.putUp(again: true) }.store(in: &watching)
        let workspace = NSWorkspace.shared.notificationCenter
        workspace.publisher(for: NSWorkspace.activeSpaceDidChangeNotification)
            .receive(on: DispatchQueue.main).sink { [weak self] _ in self?.follow(isNewSpace: true) }.store(in: &watching)
        Timer.publish(every: 0.25, on: .main, in: .common).autoconnect().sink { [weak self] _ in self?.tick() }.store(in: &watching)
        Self.all.append(self)
        guard home == .fullScreen else { return }
        // As an app leaves full screen macOS closes its Space and drops this pill on the desktop for a frame. It tells the pill
        // that it is out of sight half a second before that, so the pill goes clear, until the switch is over (stay).
        NotificationCenter.default.publisher(for: NSWindow.didChangeOcclusionStateNotification, object: panel).sink { [weak self] _ in
            guard let self, self.isUp, self.unsettled == nil else { return }
            self.setClear(!self.panel.occlusionState.contains(.visible))
        }.store(in: &watching)
    }

    private func setClear(_ isClear: Bool) {
        clearSince = isClear ? Date() : nil
        panel.alphaValue = isClear ? 0 : 1
    }

    // MARK: what it shows

    /// It is switched on, there is a chat to show, and a place for it: the full-screen one is for Macs with nothing in the
    /// way of the menu bar.
    private var shouldBeUp: Bool {
        isEnabled && !store.chats.isEmpty && (home == .desktops || Spaces.canPlace && NSScreen.screens.first.map { Camera.on($0) == nil } == true)
    }

    /// The chats as this pill shows them. Full screen can be anything (a video, a MarkRoom), so there no chat counts as in view.
    private var chats: [Chat] { state.spot == .corner || isFullRoundCamera ? store.chats : store.chats.placed(inView: store.inView) }
    /// Something is full screen on a Mac whose pill stays round the camera.
    private var isFullRoundCamera = false { didSet { if isFullRoundCamera != oldValue { refresh() } } }

    /// The chats changed, or whether it should be up did.
    private func refresh() {
        guard shouldBeUp else {
            guard isUp else { return }
            isUp = false
            pending?.cancel()
            fade(to: 0) { [weak self] in if let self, !self.isUp { self.panel.orderOut(nil) } }
            return
        }
        guard isUp else { putUp(); return }
        let new = chats
        if state.chats.map(\.drawn) == new.map(\.drawn) { state.chats = new; return }
        // Fewer chats than before: scrolled no further than they still go.
        animate(0.3) { self.state.chats = new; self.state.scroll = min(self.state.scroll, self.state.layout.travel) }
        watchPointer()
    }

    private func set(_ mode: PillMode) {
        guard mode != state.mode else { return }
        // The list opens at the main chat's end.
        if mode == .list { state.scroll = 0 }
        animate(mode == .list ? 0.42 : 0.36) {
            self.state.mode = mode
            self.state.isPeeking = false
        }
        watchPointer()
    }

    /// The same out of sight, with nothing to animate.
    private func jump(to mode: PillMode) {
        state.scroll = 0
        state.mode = mode
        state.isPeeking = false
        watchPointer()
    }

    private func animate(_ seconds: TimeInterval, _ change: () -> Void) {
        if NSWorkspace.shared.accessibilityDisplayShouldReduceMotion { change() } else { withAnimation(.smooth(duration: seconds), change) }
    }

    private func fade(to alpha: CGFloat, then: @escaping @MainActor () -> Void = {}) {
        NSAnimationContext.runAnimationGroup({ $0.duration = 0.2; panel.animator().alphaValue = alpha }, completionHandler: { MainActor.assumeIsolated(then) })
    }

    // MARK: tucked away

    /// Remembered, and the same wherever the pill is: tucked away on the desktop is tucked away in full screen too.
    private static let tuckKey = "isTucked"

    private func setTucked(_ isTucked: Bool) {
        if !Check.isOn { UserDefaults.standard.set(isTucked, forKey: Self.tuckKey) }
        pending?.cancel()
        pending = nil
        // Coming back it opens the list at once; the pointer leaving then closes it to the pill.
        set(isTucked ? .tab : .list)
        for other in Self.all where other !== self { other.jump(to: isTucked ? .tab : .pill) }
    }

    // MARK: the pointer

    private func hover(_ isIn: Bool) {
        pending?.cancel()
        pending = nil
        if state.mode == .tab { peek(isIn); return }
        // A short wait both ways: passing over the pill doesn't open it, and a slip off its edge doesn't close it.
        let work = DispatchWorkItem { [weak self] in
            self?.pending = nil
            guard let self, self.isUp, self.state.mode != .tab else { return }
            if !isIn, self.reach.holds(NSEvent.mouseLocation) || self.isHeldOpen { return }
            self.set(isIn ? .list : .pill)
        }
        pending = work
        DispatchQueue.main.asyncAfter(deadline: .now() + (isIn ? 0.12 : 0.25), execute: work)
    }

    /// The wheel or a touchpad over the open list, `by` that many points (down is less than nothing, as macOS says it).
    func scroll(_ by: CGFloat, isPrecise: Bool) {
        guard state.mode == .list else { return }
        let to = min(state.layout.travel, max(0, state.scroll - by))
        guard to != state.scroll else { return }
        if isPrecise { state.scroll = to } else { animate(0.22) { self.state.scroll = to } }
    }

    private func peek(_ isIn: Bool) {
        guard state.isPeeking != isIn else { return }
        if NSWorkspace.shared.accessibilityDisplayShouldReduceMotion { state.isPeeking = isIn } else {
            withAnimation(.spring(duration: 0.32, bounce: isIn ? 0.3 : 0)) { state.isPeeking = isIn }
        }
        watchPointer()
    }

    /// During a check, or with `--open` for screenshots.
    private var isHeldOpen: Bool { Check.isHolding || CommandLine.arguments.contains("--open") }

    /// The pill's place on the screen once it has finished moving.
    private var shape: CGRect {
        let size = state.layout.size(state.mode, isPeeking: state.isPeeking), f = panel.frame
        let isTab = state.mode == .tab, isCorner = state.spot == .corner
        let top = isTab && !isCorner && !state.spot.isIsland ? 0 : state.top
        let x = isCorner ? f.maxX - (isTab ? 0 : Self.side) - size.width : f.midX - size.width / 2
        return CGRect(x: x, y: f.maxY - state.over - top - size.height, width: size.width, height: size.height)
    }

    /// Where the pointer counts as on it: out to the screen's edge it sits by (and past the top one), and a little round the tab.
    private var reach: CGRect {
        let s = shape, f = panel.frame
        if state.mode == .tab { return s.insetBy(dx: -4, dy: -4).intersection(f) }
        return state.spot == .corner ? CGRect(x: s.minX, y: s.minY, width: f.maxX - s.minX, height: s.height)
            : CGRect(x: s.minX, y: s.minY, width: s.width, height: f.maxY - s.minY)
    }

    private func watchPointer() { host.watch(reach) }

    // MARK: where it is

    private func tick() {
        ticks += 1
        if isUp != shouldBeUp { refresh() }
        guard isUp else { return }
        // The pointer came or left without macOS telling the window (it happens when the pill changes under it).
        let isOpen = state.mode == .list || state.isPeeking, mouse = NSEvent.mouseLocation
        if pending == nil, isOpen || panel.frame.holds(mouse) {
            if isOpen, !isHeldOpen, !reach.holds(mouse) { hover(false) }
            if !isOpen, shape.holds(mouse), NSWindow.windowNumber(at: mouse, belowWindowWithWindowNumber: 0) == panel.windowNumber { hover(true) }
        }
        follow()
    }

    /// Keeps the pill in its Spaces, and moves it to its place for what the screen shows now.
    private func follow(isNewSpace: Bool = false) {
        guard isUp, let screen = NSScreen.screens.first else { return }
        // Round the camera it stays where it is, whatever is on the screen.
        if state.spot.camera != nil {
            if isNewSpace { panel.orderFrontRegardless() }
            countCovered(screen)
            isFullRoundCamera = covered > 1 || FullScreen.isSpace(screen)
            return
        }
        if Spaces.canPlace {
            guard let now = Spaces.now(screen) else { return }
            stay(now, isSwitchOver: isNewSpace)
            // Out of sight in the other kind of Space: close its list, and leave its place alone.
            if now.isFull != (home == .fullScreen) { if state.mode == .list { jump(to: .pill) }; covered = 0; return }
            if home == .fullScreen { return }
        } else if unsettled != nil {
            // macOS stopped placing it before it showed.
            return putUp()
        }
        countCovered(screen)
        let isFull = covered > 1 || !Spaces.canPlace && FullScreen.isSpace(screen)
        if isFull != (state.spot == .corner) { putUp() } else if isNewSpace, !Spaces.canPlace { panel.orderFrontRegardless() }
    }

    /// How many checks in a row found a window covering the screen without a Space of its own (a game, some video players):
    /// it has to be there twice, as an app on its way in or out of full screen looks the same.
    private var covered = 0
    private func countCovered(_ screen: NSScreen) {
        if ticks % 4 == 0 { covered = FullScreen.isCovered(screen) ? covered + 1 : 0 }
    }

    /// Keeps the pill in its own Spaces, and shows it once it is surely there.
    private func stay(_ now: Spaces.Now, isSwitchOver: Bool) {
        let wanted = home == .fullScreen ? now.full : now.desktops, isThere = Spaces.keep(panel, in: wanted)
        if let checks = unsettled {
            unsettled = checks + 1
            // In none yet can also mean that macOS hasn't said so yet: the second look is sure.
            guard isThere, !wanted.isEmpty || checks > 0 else { return }
            unsettled = nil
            if home == .fullScreen { panel.alphaValue = 1 } else { fade(to: 1) }
        } else if let clearSince, isSwitchOver || Date().timeIntervalSince(clearSince) > 1.5 {
            // Over, or never finished (a swipe that went back): either way it belongs where it is.
            setClear(false)
        }
    }

    private func putUp(again: Bool = false) {
        guard isUp || !again, let screen = NSScreen.screens.first else { return }
        pending?.cancel()
        pending = nil
        panel.orderOut(nil)
        let camera = Camera.on(screen), isPlaced = camera == nil && Spaces.canPlace
        let isCorner = camera == nil && (home == .fullScreen || covered > 1 || !isPlaced && FullScreen.isSpace(screen))
        state.spot = camera.map { $0.isIsland ? .island($0.rect.size) : .notch($0.rect.size) } ?? (isCorner ? .corner : .bar)
        Check.spot = state.spot
        state.chats = chats
        state.isPeeking = false
        state.mode = !Check.isOn && UserDefaults.standard.bool(forKey: Self.tuckKey) ? .tab : isHeldOpen ? .list : .pill
        let bar = screen.frame.maxY - screen.visibleFrame.maxY
        state.top = camera.map { screen.frame.maxY - $0.rect.maxY } ?? (isCorner ? 8 : max(2, (bar - PillLayout.pillHeight) / 2))
        // In the corner it sits under the menu bar, which slides over it when the pointer goes to the top. Round the camera it
        // is in every Space, full screen or not.
        panel.level = isCorner && !FullScreen.isForced ? NSWindow.Level(rawValue: NSWindow.Level.mainMenu.rawValue - 1) : .statusBar
        panel.collectionBehavior = isPlaced ? [.stationary, .fullScreenAuxiliary, .ignoresCycle]
            : isCorner ? [.moveToActiveSpace, .fullScreenAuxiliary, .ignoresCycle] : [.canJoinAllSpaces, .stationary, .ignoresCycle]
        if camera != nil || FullScreen.isIgnored { panel.collectionBehavior.insert(.fullScreenAuxiliary) }
        let size = CGSize(width: 480, height: min(640, screen.frame.height))
        state.room = size.height - state.top - 8
        state.over = Self.over(screen.frame, NSScreen.screens.dropFirst().map(\.frame))
        state.scroll = 0
        let x = isCorner ? screen.frame.maxX - size.width : camera.map { $0.rect.midX - size.width / 2 } ?? (screen.frame.midX - size.width / 2).rounded()
        panel.setFrame(CGRect(x: x, y: screen.frame.maxY - size.height, width: size.width, height: size.height + state.over), display: true)
        panel.alphaValue = 0
        panel.orderFrontRegardless()
        isUp = true
        clearSince = nil
        unsettled = isPlaced ? 0 : nil
        if !isPlaced { fade(to: 1) } else if let now = Spaces.now(screen) { Spaces.keep(panel, in: home == .fullScreen ? now.full : now.desktops) }
        watchPointer()
    }
}
