// The tests: reading the chat files, finished chats, the chat in view, presses, margins, the screen's edge, moves, the two pills together, coming and going with the Claude app, and the phone's code: its entry in the menu and its window.
// Needs: every file of the app but main.swift (run.sh builds them with this one). Gives: one line per test, and the exit code.
import AppKit
import SwiftUI

enum Test {
    nonisolated(unsafe) static var isRed = false
    nonisolated(unsafe) static var passed = 0, failed = 0
    static func check(_ what: String, _ isRight: Bool, _ more: @autoclosure () -> String = "") {
        if isRight { passed += 1 } else { failed += 1 }
        print(isRight ? "ok  " : "BAD ", what, isRight ? "" : more())
    }
}

@MainActor func wait(_ s: Double) { RunLoop.main.run(until: Date().addingTimeInterval(s)) }

/// A folder of made-up chat files, as PulseWise writes them.
final class Mock {
    nonisolated(unsafe) static var made: [URL] = []
    let folder: URL
    private let start = Date().timeIntervalSince1970 * 1000
    init(_ name: String) {
        folder = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent().appendingPathComponent("chats-\(name)-\(getpid())")
        try! FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        Mock.made.append(folder)
    }
    func write(_ id: Int, _ title: String, busy: Bool = true, pct: Double = 40, left: Double? = 600_000, needs: Bool = false, stopped: Bool = false, age: Double = 0, openedAgo: Double? = nil, finishedAgo: Double? = nil) {
        let now = Date().timeIntervalSince1970 * 1000
        let segs = [("Read the notes", 1.0, "done", 60_000), ("Make the changes", 0.4, "running", 300_000), ("Render the round", 0, "pending", 200_000), ("Check every cut", 0, "pending", 60_000)]
            .map { ["name": $0.0, "fill": $0.1, "state": $0.2, "weight": $0.3] as [String: Any] }
        var j: [String: Any] = ["session": "s\(id)", "host": "local_\(id)", "title": title, "busy": busy, "pct": pct, "needsInput": needs, "isStopped": stopped,
                                "canNudge": busy, "focusedAt": openedAgo.map { now - $0 } ?? start - Double(id) * 1000, "segs": segs, "updated": now - age]
        if let left { j["left"] = left }
        if let finishedAgo { j["finishedAt"] = now - finishedAgo }
        try! JSONSerialization.data(withJSONObject: j).write(to: file(id), options: .atomic)
    }
    func file(_ id: Int) -> URL { folder.appendingPathComponent("s\(id).json") }
    /// Two working, and one opened before them that waits for the person.
    func three() {
        write(1, "Island map sequence", pct: 42); write(2, "A chat with a very long name that never seems to end at all", pct: 7, left: 5_400_000)
        write(3, "Script studio", pct: 61, left: nil, needs: true)
    }
}

let camera = CGSize(width: 200, height: 32), island = CGSize(width: 88, height: 26)
let places: [(String, Spot, CGFloat)] = [("menu bar", .bar, 2), ("corner", .corner, 8), ("notch", .notch(camera), 0), ("island", .island(island), 2)]

@MainActor func face(_ chats: [Chat], _ spot: Spot, _ mode: PillMode, open: CGFloat, tucked: CGFloat = 0, peek: CGFloat = 0, top: CGFloat = 0, side: CGFloat = 0,
                     room: CGFloat = .infinity, scroll: CGFloat = 0, tuck: @escaping (Bool) -> Void = { _ in }, nudge: @escaping () -> Void = {}) -> PillFace {
    PillFace(chats: chats, now: Date(), spot: spot, mode: mode, top: top, side: side, setTucked: tuck, nudge: nudge, room: room, scroll: scroll, open: open, tucked: tucked, peek: peek)
}
/// The three chats, the first working one alone, or more than fit.
@MainActor func some(_ count: Int, _ all: [Chat]) -> [Chat] {
    if count == 1 { return Array(all.filter(\.isNudgeable).prefix(1)) }
    return (0..<count).map { i in var c = all[i % all.count]; if i >= all.count { c.session += "-\(i)" }; return c }
}

/// One, three and eight chats, and one that the person is looking at.
@MainActor func cases(_ all: [Chat]) -> [(name: String, chats: [Chat])] {
    let one = some(1, all)
    return [("1 chat", one), ("3 chats", some(3, all)), ("8 chats", some(8, all)), ("1 in view", one.placed(inView: one[0].host))]
}

struct Pixels {
    let rep: NSBitmapImageRep, scale: CGFloat
    @MainActor init(_ view: some View, scale: CGFloat) {
        let r = ImageRenderer(content: view); r.scale = scale
        self.scale = scale; rep = NSBitmapImageRep(cgImage: r.cgImage!)
    }
    func rgb(_ x: Int, _ y: Int) -> (UInt8, UInt8) { let i = y * rep.bytesPerRow + x * rep.bitsPerPixel / 8; return (rep.bitmapData![i], rep.bitmapData![i + 1]) }
    /// The box round every pixel that hits, inside `box` (points).
    func ink(_ box: CGRect, _ hit: (UInt8, UInt8) -> Bool) -> CGRect {
        var l = Int.max, t = Int.max, r = -1, b = -1
        for y in max(0, Int(box.minY * scale))..<min(rep.pixelsHigh, Int(box.maxY * scale)) {
            for x in max(0, Int(box.minX * scale))..<min(rep.pixelsWide, Int(box.maxX * scale)) {
                let p = rgb(x, y); if hit(p.0, p.1) { l = min(l, x); r = max(r, x + 1); t = min(t, y); b = max(b, y + 1) }
            }
        }
        return r < 0 ? .zero : CGRect(x: CGFloat(l) / scale, y: CGFloat(t) / scale, width: CGFloat(r - l) / scale, height: CGFloat(b - t) / scale)
    }
}

/// Which chats show, in which order, from files that change, stop or break.
@MainActor func testReading() {
    let m = Mock("reading")
    m.three(); m.write(4, "Finishing", pct: 96, left: 20_000); m.write(5, "Stopped before", busy: false, stopped: true); m.write(6, "Gone quiet", age: 200_000)
    try! Data("{\"session\":\"s7\",\"bu".utf8).write(to: m.file(7))
    let store = ChatStore(folder: m.folder)
    func ids() -> String { store.chats.map(\.session).joined(separator: " ") }
    Test.check("reading: the last opened first, whatever the others do; stopped, quiet and broken ones left out", ids() == "s1 s2 s3 s4", ids())
    Test.check("reading: the one that waits still calls", store.chats.calling?.session == "s3")
    Test.check("reading: words", store.chats[0].figure == "42%" && store.chats[0].leftText(Date()) == "10 min left" && store.chats[1].leftText(Date()) == "1h 30m left" && store.chats[0].point == "2. Make the changes")
    wait(1.1)
    try! Data("{\"session\":\"s1\",\"bu".utf8).write(to: m.file(1)); m.write(4, "Finishing", busy: false, pct: 100, left: nil); m.write(2, "Stopped now", busy: false, stopped: true)
    wait(1.2)
    Test.check("reading: a half-written file keeps its chat; one that finished shows Done; one that was stopped goes", ids() == "s1 s3 s4" && store.chats[2].figure == "Done", ids())
    wait(9.4)
    Test.check("reading: Done goes after 8 seconds, with no way to tell when it was opened", ids() == "s1 s3", ids())
    m.write(3, "Script studio", pct: 61, left: nil, needs: true, openedAgo: 0); wait(1.2)
    Test.check("reading: opening another makes it the main one", ids() == "s3 s1", ids())
}

/// The Claude app, made up: its log, its records under two accounts, and whether it is in front.
@MainActor final class FakeClaude {
    let folder = Mock("claude").folder
    var isInFront = true
    var log: URL { folder.appendingPathComponent("main.log") }
    lazy var app = ClaudeApp(log: log, records: folder.appendingPathComponent("records")) { [unowned self] in isInFront }
    func says(_ text: String) {
        if !FileManager.default.fileExists(atPath: log.path) { try! Data().write(to: log) }
        let f = try! FileHandle(forWritingTo: log); try! f.seekToEnd(); try! f.write(contentsOf: Data(text.utf8)); try! f.close()
    }
    /// As the app writes it, with the time to the second.
    func opens(_ id: String, ago: Double = 0) {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd HH:mm:ss"
        says("\(f.string(from: Date().addingTimeInterval(-ago))) [info] [CCD] LocalSessions.setFocusedSession: sessionId=\(id)\nanother line\n")
    }
    func record(_ account: String, _ id: Int, openedAgo: Double) {
        let at = folder.appendingPathComponent("records/\(account)/org"); try! FileManager.default.createDirectory(at: at, withIntermediateDirectories: true)
        try! Data("{\"title\":\"x\",\"lastFocusedAt\":\(Date().timeIntervalSince1970 * 1000 - openedAgo)}".utf8).write(to: at.appendingPathComponent("local_\(id).json"))
    }
}

/// A finished chat stays green until the person opens it.
@MainActor func testFinished() {
    let m = Mock("finished"), claude = FakeClaude()
    var isFull = false
    let hour = 3_600_000.0
    func opened(_ id: Int, _ ago: Double) { claude.record("new", id, openedAgo: ago) }
    func done(_ id: Int, _ title: String = "Done one", ago: Double = 0, stopped: Bool = false) { m.write(id, title, busy: false, pct: 100, left: nil, stopped: stopped, finishedAgo: ago) }
    // 1 to 4 were done before the app started; 5 and 6 work; 9 has no pulse and is the chat Claude shows.
    for id in 1...8 { opened(id, 3 * hour + Double(id) * 1000) }
    done(1, ago: hour); done(2, ago: 2 * hour + 5000); done(3, ago: hour, stopped: true); done(4, ago: hour / 2)
    m.write(5, "Five"); m.write(6, "Six"); claude.opens("local_9")
    let store = ChatStore(folder: m.folder, claude: claude.app) { isFull }
    func ids() -> String { store.chats.map(\.session).joined(separator: " ") }
    Test.check("finished: before the app started, not opened since: green, behind the working ones, the newest first; not after 2 hours, nor a stopped one", ids() == "s5 s6 s4 s1", ids())
    Test.check("finished: it calls", store.chats.calling?.session == "s4" && store.chats.callingBehind?.look == .done)
    done(5); wait(1.2)
    Test.check("finished: for its first 8 seconds it keeps its place", ids() == "s5 s6 s4 s1", ids())
    wait(8.2)
    Test.check("finished: not opened, it is still there after 9 seconds, behind the working one", ids() == "s6 s5 s4 s1", ids())
    claude.opens("local_4"); wait(1.3)
    Test.check("finished: opened after it finished, it goes at once", ids() == "s6 s5 s1", ids())
    claude.isInFront = false; wait(1.2)
    Test.check("finished: and doesn't come back", ids() == "s6 s5 s1", ids())
    m.write(5, "Five"); wait(1.2)
    let again = store.chats.first { $0.session == "s5" }?.look
    done(5); wait(1.2)
    Test.check("finished: working again it is a working chat, then green again", again == .working && store.chats.first { $0.session == "s5" }?.look == .done, ids())
    // 7 finishes under the person's eyes; 8 does so in full screen.
    claude.isInFront = true; m.write(7, "Seven"); claude.opens("local_7"); wait(1.3)
    done(7); wait(3)
    let early = ids(); wait(6.5)
    Test.check("finished: looked at as it finished, it goes after 8 seconds", early.contains("s7") && !ids().contains("s7"), early + " then " + ids())
    isFull = true; m.write(8, "Eight"); claude.opens("local_8"); wait(1.3); done(8); wait(9.6)
    Test.check("finished: the same in full screen stays", ids().contains("s8"), ids())
    isFull = false; wait(1.3)
    Test.check("finished: and goes once it is looked at on the desktop", !ids().contains("s8"), ids())
    // Away from Claude while it finished, then back with that chat showing.
    m.write(8, "Eight"); claude.isInFront = false; wait(1.3); done(8); wait(1.3)
    let away = ids(); claude.isInFront = true; wait(1.3)
    Test.check("finished: back in Claude with that chat showing, it goes", away.contains("s8") && !ids().contains("s8"), away + " then " + ids())
    done(6, stopped: true); wait(1.3)
    Test.check("finished: when nothing works, the finished ones are left, the newest first; a stopped one is never green", ids() == "s5 s1" && store.chats[0].figure == "Done", ids())
    // Archived without being opened, or deleted, it goes; left with points open (no end in its file) it shows for 8 seconds only.
    let record = claude.folder.appendingPathComponent("records/new/org/local_1.json"), was = try! Data(contentsOf: record)
    try! Data("{\"title\":\"x\",\"lastFocusedAt\":\(Date().timeIntervalSince1970 * 1000 - 3 * hour),\"isArchived\":true}".utf8).write(to: record); wait(1.3)
    let archived = ids(); try! was.write(to: record); wait(1.3)
    Test.check("finished: archived, it goes", archived == "s5" && ids() == "s5 s1", archived + " then " + ids())
    claude.isInFront = false; m.write(4, "Four"); wait(1.3); m.write(4, "Four", busy: false, pct: 60, left: nil); wait(1.3)
    let left = ids(); wait(8.5)
    Test.check("finished: left with points open, it goes after 8 seconds", left.contains("s4") && !ids().contains("s4"), left + " then " + ids())
    let later = ChatStore(folder: m.folder, claude: claude.app) { false }
    Test.check("finished: one already seen stays gone after a restart", later.chats.map(\.session) == ["s5", "s1"], later.chats.map(\.session).joined(separator: " "))
}

/// The chat being looked at is left to its own window: the pill shows the one opened before it.
@MainActor func testInView() {
    let m = Mock("view"), claude = FakeClaude()
    // By PulseWise's files 1 was opened last; by the app's own records, 2 was, then 3.
    m.write(1, "One"); m.write(2, "Two"); m.write(3, "Three")
    claude.record("old", 2, openedAgo: 9_000_000); claude.record("new", 2, openedAgo: 60_000); claude.record("new", 1, openedAgo: 500_000); claude.record("new", 3, openedAgo: 70_000)
    let store = ChatStore(folder: m.folder, claude: claude.app)
    func ids() -> String { store.chats.placed(inView: store.inView).map { $0.session + ($0.isInView == true ? "*" : "") }.joined(separator: " ") }
    Test.check("in view: with no log, the records say which chat is open and when each was, whatever the account", ids() == "s3 s1 s2*", ids())
    claude.opens("local_1"); wait(0.4)
    Test.check("in view: a chat that is opened gives way to the one before it, at once", ids() == "s2 s3 s1*", ids())
    claude.isInFront = false; wait(0.4)
    Test.check("in view: away from Claude, the last one opened shows, at once", ids() == "s1 s2 s3", ids())
    claude.isInFront = true; claude.says("LocalSessions.setFocusedSession: sessionId=null\n"); wait(0.4)
    let between = ids(); wait(1.2)
    Test.check("in view: the gap between two chats changes nothing, a lasting one does", between == "s2 s3 s1*" && ids() == "s1 s2 s3", between + " then " + ids())
    claude.says("LocalSessions.setFocusedSession: sessionId=local_"); wait(0.4)
    let half = ids(); claude.says("3\n"); wait(1.3)
    Test.check("in view: a line half written waits for its end", half == "s1 s2 s3" && ids() == "s1 s2 s3*", half + " then " + ids())
    claude.opens("local_9"); wait(0.4)
    Test.check("in view: a chat with no pulse hides none of them", ids() == "s3 s1 s2", ids())
    try! Data().write(to: claude.log); claude.opens("local_2"); wait(1.3)
    Test.check("in view: a new log is read from its start", ids() == "s3 s1 s2*", ids())
    claude.record("new", 1, openedAgo: -4000); wait(1.3)
    Test.check("in view: a log that goes quiet gives way to the records", ids() == "s2 s3 s1*", ids())
    let later = ClaudeApp(log: claude.log, records: claude.folder.appendingPathComponent("records")) { true }
    claude.opens("local_3", ago: 7200); later.look(alsoRecords: true)
    Test.check("in view: an old line in the log counts as old", later.inView == "local_1" && later.openedAt("local_3")! < later.openedAt("local_2")!, later.inView ?? "none")
}

/// The only chat, looked at: the desktop's pill is the small one. In full screen it is shown as ever.
@MainActor func testInViewPills() {
    let m = Mock("only"), claude = FakeClaude(); m.write(1, "One"); claude.opens("local_1")
    let store = ChatStore(folder: m.folder, claude: claude.app)
    let a = PillPanel(store: store, home: .desktops) { NSMenu() }, b = PillPanel(store: store, home: .fullScreen) { NSMenu() }
    wait(0.8)
    let whole = PillLayout(store.chats, .bar).pill.width
    Test.check("in view: the only chat's pill is small on the desktop, whole in full screen", a.shape.width == 41 && b.state.chats == store.chats && b.shape.width > 60, "\(a.shape.width) and \(b.shape.width)")
    a.set(.list); Test.check("in view: it opens into its two buttons", a.shape.size == CGSize(width: 106, height: 36), "\(a.shape.size)"); a.set(.pill)
    a.isFullRoundCamera = true; Test.check("in view: round a camera it is whole while something is full screen", a.shape.width == whole, "\(a.shape.width)"); a.isFullRoundCamera = false
    claude.isInFront = false; wait(0.4)
    Test.check("in view: away from Claude it is whole", a.shape.width == whole, "\(a.shape.width), not \(whole)")
    claude.isInFront = true; m.write(2, "Two"); wait(1.3)
    Test.check("in view: with a second chat, that one shows", a.state.chats.map(\.session) == ["s2", "s1"] && a.shape.width > 60)
    a.isEnabled = false; b.isEnabled = false; wait(0.3)
}

/// Every place on the open list does what the light under it says, in a window that is never seen.
@MainActor func testPresses(_ all: [Chat]) {
    final class Taker<V: View>: NSHostingView<V> { override func acceptsFirstMouse(for e: NSEvent?) -> Bool { true } }
    // More chats than fit too: as the list opens, scrolled half-way, and to its end.
    let many = some(14, all), room: CGFloat = 420
    for (place, spot, _) in places {
        let far = PillLayout(many, spot, room: room).travel
        let list = cases(all).filter { $0.chats.count < 8 }.map { ($0.name, $0.chats, CGFloat.infinity, CGFloat(0)) }
            + [0, far / 2, far].map { ("14 chats, scrolled \(Int($0))", many, room, $0) }
        for (name, chats, room, scroll) in list {
        let at = PillLayout(chats, spot, room: room)
        var hits: [String] = []
        let w = NSWindow(contentRect: CGRect(origin: CGPoint(x: -9000, y: -9000), size: at.list), styleMask: .borderless, backing: .buffered, defer: false)
        w.isReleasedWhenClosed = false
        w.contentView = Taker(rootView: face(chats, spot, .list, open: 1, room: room, scroll: scroll, tuck: { _ in hits.append("tuck") }, nudge: { hits.append("nudge") }).frame(width: at.list.width, height: at.list.height))
        w.alphaValue = 0; w.orderFrontRegardless(); wait(0.3)
        var areas: [(String, CGRect)] = chats.indices.filter { at.rows.indices.contains($0) }.compactMap { i in at.rowReach(i, scroll).map { (chats[i].session, $0) } }
        if let nudge = at.nudge { areas.append(("nudge", at.reach(nudge))) }
        areas.append(("tuck", at.reach(at.tuck)))
        var n = 0, bad: [String] = []
        for y in stride(from: CGFloat(1), to: at.list.height, by: 5) { for x in stride(from: CGFloat(1), to: at.list.width, by: 13) {
            // Not the outside of the round corners, nor what the camera hides.
            if hypot(x - min(max(x, 18), at.list.width - 18), y - min(max(y, 18), at.list.height - 18)) > 17 { continue }
            if let c = spot.camera, y < c.height + 1, abs(x - at.list.width / 2) < c.width / 2 + 4 { continue }
            hits = []; Check.opened = []; n += 1
            for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
                w.sendEvent(NSEvent.mouseEvent(with: type, location: CGPoint(x: x, y: at.list.height - y), modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                               windowNumber: w.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)!)
            }
            wait(0.001)
            // Where two areas meet, the buttons lie on top.
            let want = areas.last { $0.1.insetBy(dx: -0.01, dy: -0.01).contains(CGPoint(x: x, y: y)) }?.0, got = hits + Check.opened
            if got.count != 1 || got[0] != want { bad.append("\(Int(x)),\(Int(y)) \(got)") }
        } }
        w.orderOut(nil)
        Test.check("presses: \(place), \(name): \(n) places", bad.isEmpty, "\(bad.count) wrong: \(bad.prefix(4))")
        }
    }
}

/// Each light keeps the same margin on every side, and each symbol sits in the middle of its button.
@MainActor func testMargins(_ all: [Chat]) {
    Test.isRed = true; defer { Test.isRed = false }
    for (place, spot, _) in places { for (count, chats) in cases(all) {
        // (With one chat its row has no light, so its place is taken from the layout.)
        let at = PillLayout(chats, spot), size = at.list
        let p = Pixels(face(chats, spot, .list, open: 1).frame(width: size.width, height: size.height).background(.black), scale: 4)
        let named = at.rows.enumerated().map { ("chat \($0 + 1)", $1) } + (at.nudge.map { [("nudge", $0)] } ?? []) + [("chevron", at.tuck)]
        let lights = named.map { ($0.0, p.ink($0.1.insetBy(dx: -3, dy: -3)) { r, _ in r > 128 }) }
        // The camera is a neighbour too.
        var others: [CGRect] = []
        if let c = spot.camera { others.append(CGRect(x: (size.width - c.width) / 2, y: 0, width: c.width, height: at.tuck.maxY)) }
        var bad: [String] = []
        for (i, (name, a)) in lights.enumerated() {
            let near = lights.enumerated().filter { $0.offset != i }.map(\.element.1) + (name.hasPrefix("chat") ? [] : others)
            func gap(_ wall: CGFloat, _ d: (CGRect) -> CGFloat, _ beside: (CGRect) -> Bool) -> CGFloat { min(wall, near.filter(beside).map(d).filter { $0 >= 0 }.min() ?? wall) }
            let row = { (b: CGRect) in b.minY < a.maxY && b.maxY > a.minY }, column = { (b: CGRect) in b.minX < a.maxX && b.maxX > a.minX }
            let gaps = [gap(a.minX, { a.minX - $0.maxX }, row), gap(a.minY, { a.minY - $0.maxY }, column), gap(size.width - a.maxX, { $0.minX - a.maxX }, row), gap(size.height - a.maxY, { $0.minY - a.maxY }, column)]
            if gaps.contains(where: { abs($0 - PillLayout.gap) > 0.3 }) { bad.append("\(name) \(gaps)") }
            if name == "nudge" || name == "chevron" {
                let s = p.ink(a) { _, g in g > 90 }
                if hypot(s.midX - a.midX, s.midY - a.midY) > 0.5 { bad.append("\(name)'s symbol off by \(s.midX - a.midX), \(s.midY - a.midY)") }
            }
        }
        Test.check("margins: \(place), \(count)", bad.isEmpty, bad.joined(separator: "; "))
    } }
}

/// Tucked away, nothing but black touches the screen's edge (an outline there looks like a gap).
@MainActor func testEdge(_ all: [Chat]) {
    for (place, spot, _) in places.prefix(2) {
        let t = PillLayout(all, spot).tab, p = Pixels(face(all, spot, .tab, open: 0, tucked: 1).frame(width: t.width, height: t.height), scale: 1)
        let edge = spot == .corner ? p.rgb(Int(t.width) - 1, 12).0 : p.rgb(12, 0).0
        Test.check("edge: \(place)", edge == 0, "brightness \(edge)")
    }
}

let moves: [(String, Double, (CGFloat) -> (CGFloat, CGFloat, CGFloat))] = [
    ("open", 0.42, { ($0, 0, 0) }), ("close", 0.36, { (1 - $0, 0, 0) }), ("tuck", 0.36, { (1 - $0, $0, 0) }), ("back", 0.42, { ($0, 1 - $0, 1 - $0) })]
/// How far along a move is: the curve withAnimation(.smooth) runs, a spring that never overshoots.
func along(_ frame: Int, _ seconds: Double) -> CGFloat { Spring(duration: seconds, bounce: 0).value(target: 1.0, time: Double(frame) / 60) }

/// While another chat waits for the person, "+N" is yellow, and so is the line on the tucked-away tab. Both are green while
/// one has finished and none waits.
@MainActor func testCalling(_ all: [Chat]) {
    func ink(_ chats: [Chat], _ spot: Spot, tucked: CGFloat, _ hit: @escaping (UInt8, UInt8) -> Bool) -> Bool {
        let at = PillLayout(chats, spot), size = tucked == 1 ? at.tab : at.pill
        let p = Pixels(face(chats, spot, tucked == 1 ? .tab : .pill, open: 0, tucked: tucked).frame(width: size.width, height: size.height), scale: 2)
        return p.ink(CGRect(origin: .zero, size: size), hit).width > 1
    }
    func yellow(_ chats: [Chat], _ spot: Spot, tucked: CGFloat) -> Bool { ink(chats, spot, tucked: tucked) { r, g in r > 150 && g > 100 && Int(r) - Int(g) > 25 } }
    // How much green there is: the beats of the main chat have some of their own, so it is set against the same pill with none finished.
    func green(_ chats: [Chat], _ spot: Spot, tucked: CGFloat) -> Int {
        let at = PillLayout(chats, spot), size = tucked == 1 ? at.tab : at.pill
        let p = Pixels(face(chats, spot, tucked == 1 ? .tab : .pill, open: 0, tucked: tucked).frame(width: size.width, height: size.height), scale: 2)
        var n = 0
        for y in 0..<p.rep.pixelsHigh { for x in 0..<p.rep.pixelsWide { let c = p.rgb(x, y); if c.1 > 120, Int(c.1) - Int(c.0) > 50 { n += 1 } } }
        return n
    }
    let working = all.filter { $0.look == .working }, seen = all.placed(inView: all.calling?.host)
    var finished = working[1]; finished.busy = false; finished.pct = 100; finished.left = nil
    let plain = [working[0], working[1]], done = [working[0], finished], both = done + all.filter { $0.look == .waiting }
    var seenDone = finished; seenDone.isInView = true
    // (The beats are blue and green: the two pills compared show the same main chat, so only "+1" differs.)
    for (place, spot, _) in places {
        let more = [CGFloat(0), 1].map { green(done, spot, tucked: $0) - green(plain, spot, tucked: $0) }
        let less = [CGFloat(0), 1].map { green([working[0], seenDone], spot, tucked: $0) - green(plain, spot, tucked: $0) }
        Test.check("calling: \(place), green for a finished chat, not for the one in view", more.allSatisfy { $0 > 4 } && less.allSatisfy { abs($0) <= 4 }, "\(more) and \(less)")
        Test.check("calling: \(place), yellow when another waits", yellow(both, spot, tucked: 0) && yellow(both, spot, tucked: 1))
        Test.check("calling: \(place), not for the chat in view", !yellow(seen, spot, tucked: 0) && !yellow(seen, spot, tucked: 1))
        Test.check("calling: \(place)", yellow(all, spot, tucked: 0) && yellow(all, spot, tucked: 1) && !yellow(working, spot, tucked: 0) && !yellow(working, spot, tucked: 1))
    }
}

/// Opening and closing, the pill is never empty, and nothing in it goes back and forth.
@MainActor func testMoves(_ all: [Chat]) {
    for (place, spot, _) in places { for (name, chats) in cases(all) where chats.count == 1 {
        let size = PillLayout(chats, spot).list, isSmall = chats.isOnlyInView
        var least = CGFloat.infinity, ends: [CGFloat] = []
        for frame in 0...24 {
            let open = along(frame, 0.42)
            let p = Pixels(face(chats, spot, .list, open: open).frame(width: size.width, height: size.height), scale: 2)
            // (The small pill's blue mark and grey symbols are dimmer than text.)
            let text = p.ink(CGRect(origin: .zero, size: size)) { r, g in isSmall ? g > 60 : r > 100 && g > 100 }
            least = min(least, text.width)
            // In the menu bar the figure is alone at the right until the time comes in beside it.
            if spot == .bar, !isSmall, open < 0.8 { ends.append(p.ink(CGRect(x: size.width / 2, y: 0, width: size.width / 2, height: 40)) { r, g in r > 200 && g > 200 }.maxX) }
        }
        Test.check("moves: \(place), \(name), is never empty", least > (isSmall ? 8 : 20), "\(least) pt of text at the least")
        if !ends.isEmpty { Test.check("moves: the figure goes one way", zip(ends, ends.dropFirst()).allSatisfy { $0 >= $1 - 0.51 }, "\(ends)") }
    } }
}

/// The small pill in every place: at three moments of the work, waiting and done, then opening frame by frame.
@MainActor func drawSmall(_ all: [Chat], _ file: URL) {
    func one(_ pct: Double, busy: Bool = true, needs: Bool = false) -> [Chat] { var c = all[0]; c.pct = pct; c.busy = busy; c.needsInput = needs; c.isInView = true; return [c] }
    let rest = [one(8), one(42), one(90), one(42, needs: true), one(100, busy: false)]
    func cell(_ v: PillFace) -> some View { v.frame(width: 330, height: 46).background(Color(white: 0.45)).clipped() }
    let p = Pixels(VStack(spacing: 6) { ForEach(places, id: \.0) { _, spot, top in VStack(spacing: 2) {
        HStack(spacing: 4) { ForEach(rest.indices, id: \.self) { cell(face(rest[$0], spot, .pill, open: 0, top: top, side: 8)) } }
        ForEach([[0, 2, 3, 4, 5], [6, 7, 9, 12, 24]], id: \.self) { frames in
            HStack(spacing: 4) { ForEach(frames, id: \.self) { cell(face(rest[1], spot, .list, open: along($0, 0.42), top: top, side: 8)) } }
        }
    } } }, scale: 1.5)
    try! p.rep.representation(using: .png, properties: [:])!.write(to: file)
}

@MainActor func drawMoves(_ all: [Chat], _ folder: URL) {
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    for (place, spot, top) in places { for count in [1, 3] {
        let chats = some(count, all), h = PillLayout(chats, spot).list.height + 14, frames = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 18, 24]
        let p = Pixels(VStack(spacing: 6) { ForEach(moves, id: \.0) { m in
            LazyVGrid(columns: Array(repeating: GridItem(.fixed(424), spacing: 4), count: 4), spacing: 4) { ForEach(frames, id: \.self) { f in
                let (open, tucked, peek) = m.2(along(f, m.1))
                face(chats, spot, .list, open: open, tucked: tucked, peek: peek, top: top, side: 8)
                    .frame(width: 424, height: h).background(Color(white: 0.45)).clipped()
                    .overlay(alignment: .bottomLeading) { Text("\(m.0) \(f)").font(.system(size: 11)).foregroundStyle(.yellow).padding(3) }
            } }
        } }.frame(width: 1708), scale: 1)
        try! p.rep.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent("\(place)_\(count).png"))
    } }
}

/// Every chat can be scrolled to, from the main one's end and back, and the pointer at the very top of the screen is still on the pill.
@MainActor func testScroll(_ all: [Chat]) {
    let many = some(20, all)
    for (place, spot, _) in places {
        let at = PillLayout(many, spot, room: 560)
        Test.check("scroll: \(place), the list keeps to its room with every chat in it", at.list.height <= 560 && at.rows.count == 20 && at.travel > 0, "\(at.list.height), \(at.rows.count)")
        let seen = Set(stride(from: CGFloat(0), through: at.travel + 73, by: 74).flatMap { s in many.indices.filter { (at.rowReach($0, min(s, at.travel))?.height ?? 0) > 40 } })
        Test.check("scroll: \(place), all of them can be reached", seen.count == 20, "\(seen.count)")
        Test.check("scroll: \(place), a list that fits has nothing to scroll", PillLayout(some(3, all), spot, room: 560).travel == 0)
    }
    let m = Mock("scroll"); for i in 1...16 { m.write(i, "Chat \(i)") }
    let store = ChatStore(folder: m.folder), a = PillPanel(store: store, home: .desktops) { NSMenu() }
    wait(0.8)
    a.scroll(-100, isPrecise: true); Test.check("scroll: nothing moves in the closed pill", a.state.scroll == 0)
    a.set(.list); a.scroll(100, isPrecise: true); Test.check("scroll: no further up than the main chat's end", a.state.scroll == 0)
    a.scroll(-100, isPrecise: true); Test.check("scroll: a touchpad moves it as far as it says", a.state.scroll == 100, "\(a.state.scroll)")
    a.scroll(-9000, isPrecise: false); Test.check("scroll: no further down than the last", a.state.scroll == a.state.layout.travel && a.state.scroll > 0, "\(a.state.scroll)")
    a.set(.pill); a.set(.list); Test.check("scroll: opened again it starts at the main chat", a.state.scroll == 0)
    let r = a.reach; Test.check("the pointer at the very top edge is still on it", r.holds(CGPoint(x: r.midX, y: r.maxY)) && !r.contains(CGPoint(x: r.midX, y: r.maxY)))
    a.isEnabled = false; wait(0.3)
}

/// However many points a list has, its beats keep to their room.
@MainActor func testBeats(_ all: [Chat]) {
    for n in [12, 42, 90] {
        var c = all[0]; c.segs = (0..<n).map { Seg(name: "p", fill: 1, state: "done", weight: Double(1 + $0 % 7)) }
        let p = Pixels(Beats(chat: c).frame(width: PillLayout.smallBeats).frame(width: 200, height: 20, alignment: .leading).background(.black), scale: 4)
        let ink = p.ink(CGRect(x: 0, y: 0, width: 200, height: 20)) { _, g in g > 90 }
        Test.check("beats: \(n) points keep to their room", ink.maxX <= PillLayout.smallBeats + 0.5, "\(ink)")
    }
}

/// The desktops' pill and the full-screen one: tucked away together, and one alone when macOS won't place them.
/// The window and the tab reach past the top of the screen, so a press on its very edge is well inside both.
@MainActor func testTopEdge(_ all: [Chat]) {
    let screen = CGRect(x: 0, y: 0, width: 1600, height: 900)
    Test.check("top edge: past it on one screen, or with one beside it",
               PillPanel.over(screen, []) == 4 && PillPanel.over(screen, [CGRect(x: 1600, y: 0, width: 1600, height: 900), CGRect(x: 0, y: -900, width: 1600, height: 900)]) == 4)
    Test.check("top edge: not with a screen on top of it", PillPanel.over(screen, [CGRect(x: 200, y: 900, width: 1600, height: 900)]) == 0)
    // The tab as the window draws it: solid from the window's top to the tab's own bottom, and no lower.
    let t = PillLayout(all, .bar).tab, over: CGFloat = 4
    let view = PillFace(chats: all, now: Date(), spot: .bar, mode: .tab, top: 0, side: 0, setTucked: { _ in }, over: over, open: 0, tucked: 1, peek: 0)
    let p = Pixels(view.frame(width: t.width, height: t.height + over).background(.white), scale: 1)
    let rows = (0..<Int(t.height + over)).map { p.rgb(8, $0).0 }
    Test.check("top edge: the tab is solid across it", rows.dropLast(2).allSatisfy { $0 < 60 }, "\(rows)")
}

/// With the menu bar and the Dock hidden, only a game's or a player's window counts as full screen.
@MainActor func testGames() {
    func says(_ category: String?, _ path: String = "/Applications/A.app", _ id: String? = nil) -> Bool { FullScreen.isGameOrPlayer(category: category, path: path, id: id) }
    Test.check("games: one that says so", says("public.app-category.games") && says("public.app-category.action-games"))
    Test.check("games: one from a shop's folder", says(nil, "/Users/me/Library/Application Support/Steam/steamapps/common/A/A.app"))
    Test.check("games: a video player", says("public.app-category.video", "/Applications/VLC.app", "org.videolan.vlc"))
    Test.check("games: not an editor, a browser or an app that says nothing",
               !says("public.app-category.video", "/Applications/Final Cut Pro.app", "com.apple.FinalCut") && !says("public.app-category.productivity") && !says(nil))
}

@MainActor func testTwoPills(_ store: ChatStore) {
    let a = PillPanel(store: store, home: .desktops) { NSMenu() }, b = PillPanel(store: store, home: .fullScreen) { NSMenu() }
    wait(0.8)
    Test.check("two pills: one in the menu bar, one in the corner", a.state.spot == .bar && b.state.spot == .corner && a.isUp && b.isUp)
    a.setTucked(true); Test.check("two pills: tucked on the desktop, tucked in full screen", a.state.mode == .tab && b.state.mode == .tab)
    a.setTucked(false); Test.check("two pills: and back", a.state.mode == .list && b.state.mode == .pill)
    b.setTucked(true); Test.check("two pills: tucked in full screen, tucked on the desktop", a.state.mode == .tab && b.state.mode == .tab)
    b.setTucked(false); Test.check("two pills: and back there", b.state.mode == .list && a.state.mode == .pill)
    let other = NSPanel(contentRect: CGRect(x: 0, y: -400, width: 10, height: 10), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    other.alphaValue = 0; other.orderFrontRegardless(); wait(0.1)
    for _ in 0..<6 { Spaces.keep(other, in: [999_999_999]); wait(0.3) }
    Test.check("two pills: one alone once macOS won't place one of them", !Spaces.canPlace && a.isUp && !b.isUp, "can place \(Spaces.canPlace), full-screen pill up \(b.isUp)")
    a.unsettled = 0; a.panel.alphaValue = 0; wait(0.8)
    Test.check("two pills: and that one shows, even when it had yet to", a.panel.alphaValue == 1, "\(a.panel.alphaValue)")
    a.isEnabled = false; b.isEnabled = false; wait(0.4)
    Test.check("two pills: switched off", !a.isUp && !b.isUp)
}

/// PulseWise Go in the menu: how to get it, or its code; and its page in one window of the app's own.
@MainActor func testPhone(_ m: Mock) {
    // (As in ~/.claude: progress/chats, and pulsewise-go beside progress.)
    let home = m.folder.deletingLastPathComponent().appendingPathComponent("home-\(getpid())"), chats = home.appendingPathComponent("progress/chats")
    try! FileManager.default.createDirectory(at: chats, withIntermediateDirectories: true); Mock.made.append(home)
    func entry(_ phone: PhoneMenu) -> NSMenuItem? { let menu = NSMenu(); phone.add(to: menu); return menu.items.first }
    let phone = PhoneMenu(chats: chats), none = entry(phone)
    Test.check("phone: without PulseWise Go the menu says how to get it", none?.title == "Get PulseWise Go\u{2026}" && none?.action != nil && none?.target === phone && none?.submenu == nil, none?.title ?? "no entry")

    let go = home.appendingPathComponent("pulsewise-go"), port = 47999
    try! FileManager.default.createDirectory(at: go.appendingPathComponent("app"), withIntermediateDirectories: true)
    try! Data(#"{"port": 47999, "admin": "made-up"}"#.utf8).write(to: go.appendingPathComponent("settings.json"))
    let open = entry(phone)
    Test.check("phone: with it, its entry opens", open?.title == "Open PulseWise Go" && open?.submenu != nil, open?.title ?? "no entry")
    open?.submenu.map(phone.menuNeedsUpdate)
    Test.check("phone: nobody answers, so it offers to start it", open?.submenu?.items.map(\.title) == ["PulseWise Go isn\u{2019}t running", "Start it"])

    for (link, isInside) in [("http://127.0.0.1:47999/code?1#key", true), ("about:blank", true), ("https://login.tailscale.com/a/1", false), ("http://127.0.0.1:80/code", false), ("http://localhost.evil.example:47999/", false)] {
        Test.check("phone: \(link) \(isInside ? "stays in the window" : "goes to the browser")", PhoneWindow.isInside(URL(string: link)!, port: port) == isInside)
    }
    // (Nobody is at that port: the window is looked at before the page's answer comes.)
    let w = phone.window
    w.show(port: port, key: "made-up"); let first = w.window, was = w.web?.url
    Test.check("phone: its page opens in a window of its own", w.isUp && first?.title == "PulseWise Go")
    w.show(port: port, key: "made-up", more: "&away")
    Test.check("phone: asked for again, the same window loads it anew", w.window === first && w.web?.url != was && w.web?.url?.fragment == "made-up&away", "\(String(describing: w.web?.url?.path))")
    Test.check("phone: the usual keys work in it", NSApp.mainMenu?.items.count == 2)
    w.window?.close()
    Test.check("phone: closed, the page is gone too", !w.isUp && w.web == nil)
}

/// Coming and going with the Claude app.
@MainActor func testClaude() {
    var here: Double?, at = 1_000_000.0
    let run = ClaudeRun(look: { here }, now: { at })
    func after(_ ms: Double) -> Bool {
        var ended = false
        for _ in 0..<Int(ms / 250) { at += 250; if run.hasEnded() { ended = true } }
        return ended
    }
    Test.check("claude: opened at login, it waits for a Claude that hasn't come", !after(3_600_000) && run.started == 0)
    here = 5; Test.check("claude: stays while Claude runs", !after(60_000) && run.started == 5)
    here = nil; let isEarly = after(3000); here = 9
    Test.check("claude: an update closes Claude and opens it again: it stays", !isEarly && !after(60_000))
    here = nil; let isSoon = after(4000)
    Test.check("claude: Claude quit, it goes within some seconds", !isSoon && after(3500))
    if let real = ClaudeRun.find() { Test.check("claude: the real one's time stays the same", real > 0 && ClaudeRun.find() == real) }

    let home = FileManager.default.temporaryDirectory.appendingPathComponent("live-\(getpid())"), chats = home.appendingPathComponent("chats")
    try! FileManager.default.createDirectory(at: chats, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: home) }
    func pulse(_ ago: Double = 0) { try! Data("{\"at\": \(Int(Comeback.now - ago))}".utf8).write(to: Comeback.asked(chats)) }
    func isThere(_ file: URL) -> Bool { FileManager.default.fileExists(atPath: file.path) }
    pulse(); Test.check("claude: a pulse starts it, and the note goes", Comeback.isWelcome(chats: chats, claude: 5) && !isThere(Comeback.asked(chats)))
    Comeback.quit(chats: chats, claude: 5); pulse()
    Test.check("claude: quit by the person, a pulse doesn't bring it back", !Comeback.isWelcome(chats: chats, claude: 5) && isThere(Comeback.quitNote(chats)))
    pulse(); Test.check("claude: nor does the next one", !Comeback.isWelcome(chats: chats, claude: 5))
    pulse(); Test.check("claude: Claude restarted since, a pulse does", Comeback.isWelcome(chats: chats, claude: 9) && !isThere(Comeback.quitNote(chats)))
    Comeback.quit(chats: chats, claude: 5)
    Test.check("claude: opened by the person, it stays, and so for the next pulse", Comeback.isWelcome(chats: chats, claude: 5) && !isThere(Comeback.quitNote(chats)))
    Comeback.quit(chats: chats, claude: 5); pulse(120_000)
    Test.check("claude: a note a pulse left long ago counts for nothing", Comeback.isWelcome(chats: chats, claude: 5))
}

MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.accessory)
    let m = Mock("three"); m.three()
    let store = ChatStore(folder: m.folder), all = store.chats, args = CommandLine.arguments
    if let i = args.firstIndex(of: "moves"), args.indices.contains(i + 1) { drawMoves(all, URL(fileURLWithPath: args[i + 1])); drawSmall(all, URL(fileURLWithPath: args[i + 1]).appendingPathComponent("small.png")); exit(0) }
    if args.contains("presses") { testPresses(all); testTopEdge(all); testGames() }
    if args.contains("drawing") { testMargins(all); testEdge(all); testCalling(all); testMoves(all); testBeats(all) }
    if args.contains("scroll") { testScroll(all) }
    if args.contains("pills") { testTwoPills(store) }
    if args.contains("reading") { testReading() }
    if args.contains("finished") { testFinished() }
    if args.contains("view") { testInView(); testInViewPills() }
    if args.contains("claude") { testClaude() }
    if args.contains("phone") { testPhone(m) }
    Mock.made.forEach { try? FileManager.default.removeItem(at: $0) }
    print("\(Test.passed) \(Test.failed)")
    exit(Test.failed == 0 ? 0 : 1)
}
