// Coming and going with the Claude app: closes PulseWise Live once Claude was quit, and keeps it closed after the person's own Quit
// until Claude has been restarted, though PulseWise starts it as a pulse starts.
// Needs: nothing outside itself. Gives: ClaudeRun (started, hasEnded) and Comeback (isWelcome, quit).
import AppKit

@MainActor final class ClaudeRun {
    /// How long Claude has to be gone: an update closes it and opens it again.
    private static let grace = 5000.0
    private let look: @MainActor () -> Double?
    private let now: @MainActor () -> Double
    private var wasHere = false
    private var goneAt: Double?

    /// `look`: when the Claude app that runs now was started, or nil.
    init(look: @escaping @MainActor () -> Double? = ClaudeRun.find, now: @escaping @MainActor () -> Double = { Comeback.now }) {
        self.look = look
        self.now = now
    }

    /// When this run of Claude began, in milliseconds; 0 while it doesn't run.
    var started: Double { look() ?? 0 }

    /// Claude ran while this app did, and was quit. (Opened at login, the app waits for a Claude that hasn't come yet.)
    func hasEnded() -> Bool {
        if look() != nil { wasHere = true; goneAt = nil; return false }
        guard wasHere else { return false }
        let since = goneAt ?? now()
        goneAt = since
        return now() - since >= Self.grace
    }

    static func find() -> Double? {
        // (The system knows no time for one that was started from a terminal: its process's number tells the runs apart as well.)
        NSRunningApplication.runningApplications(withBundleIdentifier: "com.anthropic.claudefordesktop").filter { !$0.isTerminated }
            .map { $0.launchDate.map { ($0.timeIntervalSince1970 * 1000).rounded(.down) } ?? Double($0.processIdentifier) }.min()
    }
}

/// Two notes beside the chats' folder: live-asked.json, which PulseWise writes just before it starts this app as a pulse starts, and
/// live-quit.json, the person's Quit: when, and in which run of Claude.
enum Comeback {
    private static let fresh = 30_000.0
    static var now: Double { (Date().timeIntervalSince1970 * 1000).rounded(.down) }
    static func asked(_ chats: URL) -> URL { chats.deletingLastPathComponent().appendingPathComponent("live-asked.json") }
    static func quitNote(_ chats: URL) -> URL { chats.deletingLastPathComponent().appendingPathComponent("live-quit.json") }

    /// Whether to stay: not when a pulse started it after the person quit it in this same run of Claude. Opened in any other way, it stays.
    static func isWelcome(chats: URL, claude: Double) -> Bool {
        let at = number(asked(chats), "at"), run = number(quitNote(chats), "claude")
        try? FileManager.default.removeItem(at: asked(chats))
        if let at, let run, abs(now - at) < fresh, run == claude { return false }
        try? FileManager.default.removeItem(at: quitNote(chats))
        return true
    }

    static func quit(chats: URL, claude: Double) {
        guard let note = try? JSONSerialization.data(withJSONObject: ["at": Int(now), "claude": Int(claude)]) else { return }
        try? note.write(to: quitNote(chats), options: .atomic)
    }

    private static func number(_ file: URL, _ key: String) -> Double? {
        guard let data = try? Data(contentsOf: file), let kept = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return (kept[key] as? NSNumber)?.doubleValue
    }
}
