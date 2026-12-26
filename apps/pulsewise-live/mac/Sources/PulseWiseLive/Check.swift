// For checking the pill on the real screen: `--check` hovers it, presses all over each row and every button, tucks it,
// draws the tab out, opens it again and leaves, says what happened, then quits. The pointer moves for about 10 seconds; presses go only to the
// pill's own window. Use it with a folder of test chats (`--chats`) and a place (`--menu-bar`, `--corner`, `--notch` or
// `--island`): without one there are two pills. The tests that leave the screen alone are in Tests/.
// Needs: PillPanel (Panel.swift), PillLayout (PillView.swift). Gives: Check, and one printed line for each thing it tries.
import AppKit

@MainActor enum Check {
    static let isOn = CommandLine.arguments.contains("--check")
    /// The chats a press would have opened, in place of opening them.
    static var opened: [String] = []
    /// Holds the list open while its rows are pressed, whatever a hand on the mouse does meanwhile.
    static var isHolding = false
    /// Where the pill was last put.
    static var spot = Spot.bar

    static func run(notes: URL, chats: [Chat]) async {
        func wait(_ s: Double) async { try? await Task.sleep(for: .seconds(s)) }
        await wait(1)
        guard FullScreen.isIgnored || FullScreen.isForced || spot.camera != nil else { return print("Say where: --menu-bar, --corner, --notch 200x32 or --island 88x26.") }
        guard let panel = NSApp.windows.first(where: { $0 is FreePanel && $0.isVisible }), let screen = NSScreen.screens.first else { return print("The pill is not up.") }
        let b = panel.frame, isCorner = spot == .corner, hidden = spot.camera?.height ?? 0
        // Points count from the top of the screen here.
        func isPill(_ x: CGFloat, _ y: CGFloat) -> Bool {
            NSWindow.windowNumber(at: CGPoint(x: x, y: screen.frame.maxY - y), belowWindowWithWindowNumber: 0) == panel.windowNumber
        }
        func extent() -> CGRect {
            let row: CGFloat = isCorner ? 20 : 4
            let xs = stride(from: b.minX + 1, to: b.maxX, by: 1).filter { isPill($0, row) }
            guard let l = xs.first, let r = xs.last else { return .zero }
            let ys = stride(from: CGFloat(0.5), to: screen.frame.maxY - b.minY, by: 1).filter { isPill((l + r) / 2, $0) }
            return CGRect(x: l, y: ys.first ?? 0, width: r - l + 1, height: (ys.last ?? 0) - (ys.first ?? 0) + 1)
        }
        var put = CGPoint.zero
        func go(_ x: CGFloat, _ y: CGFloat) { put = CGPoint(x: x, y: y); CGWarpMouseCursorPosition(put) }
        var misses = 0
        func press(_ x: CGFloat, _ y: CGFloat) {
            guard isPill(x, y) else { misses += 1; return }
            for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
                let at = CGPoint(x: x - b.minX, y: screen.frame.maxY - y - b.minY)
                if let e = NSEvent.mouseEvent(with: type, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                              windowNumber: panel.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1) { panel.sendEvent(e) }
            }
        }
        func say(_ what: String, _ isRight: Bool) { let at = CGEvent(source: nil)?.location ?? put
            let moved = put != .zero && hypot(at.x - put.x, at.y - put.y) > 3
            print(isRight ? "ok  " : moved ? "?   " : "BAD ", what, moved && !isRight ? "(a hand moved the mouse meanwhile: run it again)" : "", extent().integral) }

        let home = CGEvent(source: nil)?.location ?? .zero
        print(isCorner ? "corner" : spot == .bar ? "menu bar" : spot.isIsland ? "island" : "notch")
        func isOpen() -> Bool { extent().height > max(60, hidden + 24) }
        let pill = extent()
        say("the pill", pill.width > 40 && !isOpen())
        say("clicks below the pill go to the app underneath", !isPill(b.midX, 200) && !isPill(b.midX, 60))
        isHolding = true
        go(pill.midX, pill.midY)
        let drop: CGFloat = isCorner ? 8 : spot == .bar || spot.isIsland ? 2 : 0, room = b.height - drop - 8
        for _ in 0..<20 where extent().height < PillLayout(chats, spot, room: room).list.height - 6 { await wait(0.1) }
        await wait(0.3)
        say("hover opens the list", isOpen())
        let at = PillLayout(chats, spot, room: room)
        let left = isCorner ? b.maxX - PillPanel.side - at.list.width : b.midX - at.list.width / 2, top = drop
        // Every 16 points across and 4 down, over the whole of each row and the seams between them.
        // (Rows out of sight are the tests' part.)
        for (i, row) in at.rows.enumerated() where i == 0 || at.reel.contains(row) {
            var missed: [String] = [], n = 0
            for y in stride(from: row.minY, through: row.maxY, by: 4) {
                for x in stride(from: row.minX, through: row.maxX, by: 16) {
                    opened = []; n += 1
                    press(left + x, top + y)
                    await wait(0.002)
                    if opened != [chats[i].session] { missed.append("\(Int(x)),\(Int(y))") }
                }
            }
            say("row \(i + 1): \(n - missed.count) of \(n) places open its chat \(missed.prefix(5))", missed.isEmpty)
        }
        if let place = at.nudge {
            press(left + place.midX, top + place.midY); await wait(0.3)
            let asked = chats.filter { $0.isNudgeable && $0.canNudge == true }
            let left = asked.filter { FileManager.default.fileExists(atPath: notes.appendingPathComponent("\($0.session).json").path) }
            say("one Nudge left a note for \(left.count) of \(asked.count) working chats", left.count == asked.count)
        }
        press(left + at.tuck.midX, top + at.tuck.midY)
        isHolding = false
        go(b.midX, 300); await wait(0.9)
        let tab = extent()
        say("the chevron tucks it away", isCorner ? tab.width < 10 : tab.height < hidden + 10)
        isCorner ? go(b.maxX - 3, tab.midY) : go(b.midX, 3); await wait(0.7)
        let out = extent()
        say("the pointer draws the tab out", isCorner ? out.width > 15 : out.height > hidden + 15)
        // Pushed all the way up, the pointer is on the screen's very edge (an island floats below it).
        if !isCorner, !spot.isIsland {
            go(b.midX, 0); await wait(0.4)
            say("a press on the very top edge reaches the tab", isPill(b.midX, 0))
        }
        isCorner ? press(b.maxX - 6, out.midY) : press(b.midX, spot.isIsland ? 6 : 0); await wait(0.8)
        say("a press opens the list", isOpen())
        await wait(0.6)
        say("and it stays open under the pointer", isOpen())
        go(home.x, home.y); await wait(1)
        say("the pointer leaving closes it", !isOpen())
        if misses > 0 { print("     \(misses) presses held back: something else was on top there") }
    }
}
