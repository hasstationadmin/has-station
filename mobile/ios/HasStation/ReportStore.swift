import Foundation

/// One shared monthly report (DA, WWH or Terrific Ten). Every save is sent with the values it started from, so nobody's work is overwritten.
@MainActor
final class ReportStore: ObservableObject {
    let kind: String
    @Published var month: String
    /// The airline of a DA that is kept as one report per airline (LHG: LH and LX).
    @Published var part: String?
    @Published private(set) var sheet: JSON?
    @Published private(set) var busy = false
    @Published var problem = ""
    /// An open form keeps the page still; the newer version is loaded when it closes.
    var editing = false { didSet { if !editing, outdated { outdated = false; Task { await load() } } } }
    private var outdated = false

    init(kind: String, part: String? = nil) {
        self.kind = kind
        self.part = part
        month = Self.thisMonth
    }

    nonisolated static var thisMonth: String { max("2026-01", String(AccountStatistics.today.prefix(7))) }
    var key: String { month + "|" + (part ?? "") }

    private func path(_ suffix: String = "") -> String { "/has-report-api/\(kind)/\(month)\(suffix)" + (part.map { "?part=" + $0 } ?? "") }

    func load() async {
        let wanted = key
        do {
            let latest = try await API.shared.load(path())
            guard wanted == key, !Task.isCancelled else { return }
            sheet = latest
            problem = ""
        } catch { if wanted == key, !Task.isCancelled { problem = error.localizedDescription } }
    }

    func open() async {
        if sheet?.month.text != month || sheet?.scope.part.text != part ?? "" { sheet = nil }
        await load()
        await watch()
    }

    /// `start` is the report as it was when the form opened.
    func save(_ values: [String: Any], from start: JSON) async throws {
        let before = Dictionary(uniqueKeysWithValues: values.keys.map { ($0, start.cells[$0].value.raw ?? "") })
        try await send("", ["revision": start.revision.int, "layoutRevision": start.layoutRevision.int, "values": values, "baseValues": before])
    }

    func changeRows(_ delta: Int, day: Int? = nil, confirmed: Bool = false) async throws {
        var body: [String: Any] = ["delta": delta, "confirmRemoval": confirmed]
        if let day { body["day"] = day }
        try await send("/rows", versioned(body))
    }

    func clear() async throws { try await send("/clear", versioned(["confirmClear": true])) }

    func export() async throws -> URL {
        let scope = sheet?.scope ?? JSON()
        return try await API.shared.file(path("/export"), name: JSON.joined(scope.station, scope.account, scope.part, JSON(kind.uppercased()), JSON(month), by: "_") + ".xlsx")
    }

    private func versioned(_ body: [String: Any]) -> [String: Any] {
        body.merging(["revision": sheet?.revision.int ?? 0, "layoutRevision": sheet?.layoutRevision.int ?? 0]) { $1 }
    }

    private func send(_ suffix: String, _ body: [String: Any]) async throws {
        guard !busy else { throw APIError(message: "Wait for the report to finish saving.") }
        busy = true
        defer { busy = false }
        _ = try await API.shared.load(path(suffix), body: body)
        await load()
    }

    // MARK: Other people's changes

    private func watch() async {
        var pause: UInt64 = 2
        while !Task.isCancelled {
            do {
                for try await line in try await API.shared.lines(path("/stream")) {
                    pause = 2
                    if line.hasPrefix("data:"), let state = try? JSONSerialization.jsonObject(with: Data(line.dropFirst(5).utf8)) { await compare(JSON(state)) }
                }
            } catch { if let state = try? await API.shared.load(path("/updates")) { await compare(state) } }
            try? await Task.sleep(nanoseconds: pause * 1_000_000_000)
            pause = min(pause * 2, 30)
        }
    }

    private func compare(_ state: JSON) async {
        guard let sheet, !busy, !Task.isCancelled else { return }
        let linked = kind == "wwh" && (state.daRevision.int != sheet.daRevision.int || state.rechargeRevision.int != sheet.rechargeRevision.int)
        guard state.revision.int != sheet.revision.int || linked else { return }
        if editing { outdated = true } else { await load() }
    }
}
