// Which chat the person is looking at in the Claude app, and when they last opened each one. The app's log says at once which
// chat it shows; its record of each chat holds the time, a few seconds late. This only reads them.
// Needs: nothing outside itself.
// Gives: ClaudeApp (look, inView, openedAt, isPutAway).
import AppKit

@MainActor final class ClaudeApp {
    /// The chat being looked at, by its id in the app: none while the app isn't in front, or shows something else.
    private(set) var inView: String?

    private let log: URL, records: URL
    private let isInFront: @MainActor () -> Bool
    /// The chat the app shows, whether it is in front or not.
    private var shown: String?
    /// Since when it says it shows none, by the log's own time: it does for a moment between two chats.
    private var noneSince: Date?
    /// How far the log has been read, and when it last named a chat, or none (in milliseconds, as every time here).
    private var end: UInt64 = 0
    private var saidAt: Double = 0
    private var opened: [String: Double] = [:]
    private var read: [URL: Date] = [:]
    /// The records that say their chat is archived, and the chats put away: archived in every record they have, or with none left.
    private var archived: Set<URL> = [], away: Set<String> = []

    init(log: URL = .homeDirectory.appending(path: "Library/Logs/Claude/main.log"),
         records: URL = .homeDirectory.appending(path: "Library/Application Support/Claude/claude-code-sessions"),
         isInFront: @escaping @MainActor () -> Bool = ClaudeApp.hasFront) {
        self.log = log
        self.records = records
        self.isInFront = isInFront
    }

    /// When the person last opened that chat.
    func openedAt(_ host: String) -> Double? { opened[host] }

    /// The person archived or deleted that chat.
    func isPutAway(_ host: String) -> Bool { away.contains(host) }

    /// Looks again: at the log each time, and at the records too when asked.
    func look(alsoRecords: Bool) {
        readLog()
        if alsoRecords { readRecords() }
        if let since = noneSince, Date().timeIntervalSince(since) > 1 { shown = nil; noneSince = nil }
        inView = isInFront() ? shown : nil
    }

    /// The Claude app is the one in front, with a window that can be seen.
    static func hasFront() -> Bool {
        guard let app = NSWorkspace.shared.frontmostApplication, app.bundleIdentifier == "com.anthropic.claudefordesktop" else { return false }
        return FullScreen.windows(of: app.processIdentifier).contains { $0.width > 300 && $0.height > 300 }
    }

    /// The last chat the log names in what was added to it.
    private func readLog() {
        guard let file = try? FileHandle(forReadingFrom: log), let size = try? file.seekToEnd() else { return }
        defer { try? file.close() }
        // Shorter than before: the app began a new one.
        if size < end { end = 0 }
        guard size > end else { return }
        try? file.seek(toOffset: max(end, size > 1_000_000 ? size - 1_000_000 : 0))
        guard let new = try? file.readToEnd(), let lineEnd = new.lastIndex(of: 10) else { return }
        // A line still being written is read next time.
        end = size - UInt64(new.endIndex - 1 - lineEnd)
        let marker = Data("LocalSessions.setFocusedSession: sessionId=".utf8)
        guard let at = new.range(of: marker, options: .backwards, in: new.startIndex..<lineEnd) else { return }
        let id = String(decoding: new[at.upperBound..<lineEnd].prefix { $0 > 32 }, as: UTF8.self)
        // Each line begins with its time, to the second: its end is taken, so it counts as after what came before it.
        let start = new[..<at.lowerBound].lastIndex(of: 10).map { $0 + 1 } ?? new.startIndex
        let time = Self.time.date(from: String(decoding: new[start..<at.lowerBound].prefix(19), as: UTF8.self))
        saidAt = (time.map { $0.addingTimeInterval(0.999) } ?? Date()).timeIntervalSince1970 * 1000
        guard id != "null" else { noneSince = noneSince ?? min(Date(), Date(timeIntervalSince1970: saidAt / 1000)); return }
        noneSince = nil
        opened[id] = max(opened[id] ?? 0, saidAt)
        shown = id
    }
    private static let time: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd HH:mm:ss"
        return f
    }()

    /// The records that changed. A chat can have one under each account that was signed in here: the newest time counts.
    private func readRecords() {
        struct Record: Decodable { let lastFocusedAt: Double?, isArchived: Bool? }
        let fm = FileManager.default
        func inside(_ folder: URL) -> [URL] { (try? fm.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)) ?? [] }
        let here = inside(records).flatMap(inside).flatMap(inside).filter { $0.lastPathComponent.hasPrefix("local_") && $0.pathExtension == "json" }
        for file in here {
            guard let mtime = try? fm.attributesOfItem(atPath: file.path)[.modificationDate] as? Date, read[file] != mtime,
                  let data = try? Data(contentsOf: file), let record = try? JSONDecoder().decode(Record.self, from: data) else { continue }
            read[file] = mtime
            if record.isArchived == true { archived.insert(file) } else { archived.remove(file) }
            let id = file.deletingPathExtension().lastPathComponent
            opened[id] = max(opened[id] ?? 0, record.lastFocusedAt ?? 0)
        }
        // (A folder that can't be read just now looks empty: with no record at all, nothing is known.)
        if !here.isEmpty {
            func ids(_ files: some Sequence<URL>) -> Set<String> { Set(files.map { $0.deletingPathExtension().lastPathComponent }) }
            away = ids(read.keys).subtracting(ids(here.filter { !archived.contains($0) }))
        }
        // One opened well after the log's last word: the log is new, or the app no longer writes this there.
        if let last = opened.max(by: { $0.value < $1.value }), last.value > saidAt + 2000 { shown = last.key; noneSince = nil }
    }
}
