// Reads PulseWise's own per-chat files (~/.claude/progress/chats/<session>.json) and says which chats to show, in order. It
// changes none of them: a Nudge is a note of its own, in the folder beside them.
// Needs: ClaudeApp (InView.swift), FullScreen (FullScreen.swift).
// Gives: ChatStore (the chats, once a second; the one in view, at once; nudge) and Chat, with its words.
import AppKit
import Combine

struct Seg: Decodable, Equatable {
    var name: String
    var fill: Double
    var state: String
    var weight: Double
}

struct Chat: Decodable, Equatable, Identifiable {
    var session: String
    var host: String?
    var title: String?
    var busy: Bool
    var pct: Double
    var left: Double?
    var needsInput: Bool?
    var isStopped: Bool?
    var focusedAt: Double?
    var segs: [Seg]?
    var updated: Double
    /// When its work ended, in milliseconds: kept in the file, so it outlives a restart.
    var finishedAt: Double?
    /// This chat's PulseWise reads the notes `nudge` leaves.
    var canNudge: Bool?
    /// The person is looking at this chat (not in the file: `placed` says so).
    var isInView: Bool?

    var id: String { session }
    /// Without what changes on every save and moves nothing on the pill.
    var drawn: Chat { var c = self; c.updated = 0; c.left = nil; c.focusedAt = nil; return c }
    var name: String { title.flatMap { $0.isEmpty ? nil : $0 } ?? "Untitled chat" }
    /// The Claude app can open it: a chat in a terminal has no place there.
    var canOpen: Bool { host?.range(of: "^local_[A-Za-z0-9-]{1,64}$", options: .regularExpression) != nil }
    /// Working on a list, so Nudge asks it to catch up.
    var isNudgeable: Bool { look == .working && point != nil }

    enum Look { case working, waiting, done }
    var look: Look { !busy ? .done : needsInput == true ? .waiting : .working }

    /// The point being worked on, with its number in the list.
    var point: String? {
        guard let segs, let i = segs.firstIndex(where: { $0.state == "running" }) ?? segs.firstIndex(where: { $0.state == "pending" }) else { return nil }
        return "\(i + 1). \(segs[i].name)"
    }

    /// Time left in words, counted down from when the file was written.
    func leftText(_ now: Date) -> String? {
        guard look == .working, let left, left > 0 else { return nil }
        let min = max(0, left - (now.timeIntervalSince1970 * 1000 - updated)) / 60_000
        if min < 1 { return "under 1 min left" }
        let m = Int(min.rounded())
        return m < 60 ? "\(m) min left" : "\(m / 60)h \(m % 60)m left"
    }
}

@MainActor final class ChatStore: ObservableObject {
    @Published private(set) var chats: [Chat] = []
    @Published private(set) var now = Date()
    /// The chat the person is looking at, by its id in the app.
    @Published private(set) var inView: String?

    /// A busy chat that stopped writing this long ago has gone (PulseWise writes a sign of life every 30 s).
    private let goneAfter: Double = 120_000
    /// A finished chat keeps its place this long. Then it waits, behind the working ones, for the person to open it.
    private let doneFor: Double = 8_000
    /// One never opened goes after this long.
    private let unopenedFor: Double = 7_200_000

    private let folder: URL
    private let claude: ClaudeApp
    private var read: [String: (mtime: Date, chat: Chat)] = [:]
    /// When each finished chat finished, for one whose file doesn't say.
    private var sawEnd: [String: Double] = [:]
    /// The chats the person was looking at as they finished: they have been seen.
    private var endedInView: Set<String> = []
    /// The finish of each chat already seen or opened, kept over a restart, so it never turns green again.
    private var cleared: [String: Double] = UserDefaults.standard.dictionary(forKey: "cleared") as? [String: Double] ?? [:]
    private let isFull: @MainActor () -> Bool
    private var ticks = 0
    /// The Nudge notes lying there, and when each was last written.
    private var notes: [URL: Date] = [:]
    private var watching: Set<AnyCancellable> = []

    init(folder: URL, claude: ClaudeApp? = nil, isFull: @escaping @MainActor () -> Bool = ChatStore.hasFull) {
        self.folder = folder
        self.isFull = isFull
        self.claude = claude ?? ClaudeApp()
        refresh()
        Timer.publish(every: 0.25, on: .main, in: .common).autoconnect().sink { [weak self] _ in
            guard let self else { return }
            self.ticks += 1
            if self.ticks % 4 == 0 { self.refresh() } else { self.look() }
        }.store(in: &watching)
        NSWorkspace.shared.notificationCenter.publisher(for: NSWorkspace.didActivateApplicationNotification)
            .receive(on: DispatchQueue.main).sink { [weak self] _ in self?.look() }.store(in: &watching)
    }

    /// Something is full screen: it can be anything, so no chat counts as looked at.
    static func hasFull() -> Bool { NSScreen.screens.first.map { FullScreen.isSpace($0) || FullScreen.isCovered($0) } ?? false }

    /// Whether the person turned to another chat. With no pulse to show there is no need to know.
    private func look() {
        guard !chats.isEmpty else { return }
        claude.look(alsoRecords: false)
        if inView != claude.inView { refresh() }
    }

    private func refresh() {
        let fm = FileManager.default
        let now = Date()
        // The folder can't be read just now: keep what is shown. (Not there at all: PulseWise has nothing to show.)
        var files: [URL] = []
        if fm.fileExists(atPath: folder.path) {
            guard let found = try? fm.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey], options: .skipsHiddenFiles) else { return }
            files = found
        }
        var next: [String: (mtime: Date, chat: Chat)] = [:]
        var ended: [Chat] = []
        for file in files where file.pathExtension == "json" {
            let key = file.lastPathComponent
            let mtime = (try? fm.attributesOfItem(atPath: file.path)[.modificationDate] as? Date) ?? .distantPast
            let old = read[key]
            if let old, old.mtime == mtime { next[key] = old; continue }
            // Caught half written: keep the last good copy and read it again next second.
            guard let data = try? Data(contentsOf: file), let chat = try? JSONDecoder().decode(Chat.self, from: data) else {
                if let old { next[key] = old }
                continue
            }
            if let old, old.chat.busy, !chat.busy { ended.append(chat) }
            if chat.busy { sawEnd[chat.session] = nil; endedInView.remove(chat.session) }
            next[key] = (mtime, chat)
        }
        read = next
        let ms = now.timeIntervalSince1970 * 1000
        for chat in ended { sawEnd[chat.session] = ms }
        func end(_ chat: Chat) -> Double? { chat.finishedAt ?? sawEnd[chat.session] }
        // Working, or finished in the last 2 hours (not one the person stopped) and not yet seen.
        var shown = next.values.map(\.chat).filter { chat in
            if chat.busy { return ms - chat.updated < goneAfter }
            guard chat.isStopped != true, let at = end(chat) else { return false }
            return ms - at < unopenedFor && cleared[chat.session] != at
        }
        if !shown.isEmpty { claude.look(alsoRecords: true) }
        // Full screen is asked about only when it matters: a finished chat is the one Claude shows.
        let isLooking = shown.contains { !$0.busy && $0.host != nil && $0.host == claude.inView } && !isFull()
        for chat in ended where isLooking && chat.host == claude.inView { endedInView.insert(chat.session) }
        shown = shown.filter { chat in
            guard !chat.busy, let at = end(chat) else { return true }
            let isNew = ms - at < doneFor
            if let host = chat.host, claude.isPutAway(host) { return false }
            // Left with points open (its file gives no end), or no way to tell when it was opened: it only has its first 8 seconds.
            guard chat.finishedAt != nil, let host = chat.host, let opened = claude.openedAt(host) else { return isNew }
            let isSeen = opened > at || (endedInView.contains(chat.session) ? !isNew : isLooking && host == claude.inView)
            if isSeen { cleared[chat.session] = at }
            return !isSeen
        }
        keepCleared(ms)
        for i in shown.indices {
            // The app knows it better than the chat's file, which can hold the time from another account's record.
            if let host = shown[i].host, let at = claude.openedAt(host) { shown[i].focusedAt = at }
        }
        // The one the person opened last is the main one. A chat finished a while ago is behind them all, the newest first.
        func order(_ chat: Chat) -> (Int, Double, String) {
            guard !chat.busy, let at = end(chat), ms - at >= doneFor else { return (1, chat.focusedAt ?? 0, chat.session) }
            return (0, at, chat.session)
        }
        shown.sort { order($0) > order($1) }
        // Published only when something on screen can change: the words count in minutes, so every 5 s is plenty.
        if shown != chats { chats = shown; self.now = now } else if !shown.isEmpty, now.timeIntervalSince(self.now) >= 5 { self.now = now }
        if inView != claude.inView { inView = claude.inView }
    }

    /// Remembers which finishes were seen, for as long as they could still show.
    private func keepCleared(_ ms: Double) {
        cleared = cleared.filter { ms - $0.value < unopenedFor }
        let kept = UserDefaults.standard.dictionary(forKey: "cleared") as? [String: Double] ?? [:]
        if kept != cleared { UserDefaults.standard.set(cleared, forKey: "cleared") }
    }

    /// Presses Nudge in that chat: a note beside PulseWise's own files, which the chat's PulseWise reads within a second or
    /// so and answers as if its own button was pressed.
    func nudge(_ chat: Chat) {
        guard chat.session.range(of: "^[A-Za-z0-9-]{1,64}$", options: .regularExpression) != nil else { return }
        let place = folder.deletingLastPathComponent().appendingPathComponent("nudges")
        try? FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
        let file = place.appendingPathComponent("\(chat.session).json")
        let note = "{\"v\":1,\"session\":\"\(chat.session)\",\"at\":\(Int(Date().timeIntervalSince1970 * 1000))}"
        try? Data(note.utf8).write(to: file, options: .atomic)
        // Taken away after 15 s, counted from the last press.
        let at = Date()
        notes[file] = at
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
            guard let self, self.notes[file] == at else { return }
            self.notes[file] = nil
            try? FileManager.default.removeItem(at: file)
        }
    }
}

extension [Chat] {
    /// As the pill shows them while the person looks at one of them: that one goes last, as its own window shows its pulse.
    func placed(inView host: String?) -> [Chat] {
        guard let host, let i = firstIndex(where: { $0.host == host }) else { return self }
        var others = self, seen = others.remove(at: i)
        seen.isInView = true
        return others + [seen]
    }
    /// The only one is the one the person is looking at.
    var isOnlyInView: Bool { count == 1 && self[0].isInView == true }
    /// The chat that colours "+N": of those behind the main one, one that waits for the person, else a finished one.
    var callingBehind: Chat? { Array(dropFirst()).calling }
    /// The chat to call the person for, wherever it is in the order: one that waits for them, else one that has finished.
    /// (Not the one they are looking at.)
    var calling: Chat? {
        let others = filter { $0.isInView != true }
        return others.first { $0.look == .waiting } ?? others.first { $0.look == .done }
    }
}
