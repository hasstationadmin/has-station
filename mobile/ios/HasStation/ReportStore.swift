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
    var editing = false { didSet { if !editing, outdated, !changed, saving == nil { outdated = false; Task { await load() } } } }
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
        if changed, !(await flush()) { return }
        let wanted = key
        do {
            let latest = try await API.shared.load(path())
            guard wanted == key, !Task.isCancelled else { return }
            // Typed while this was loading: keep it, and take the newer version after it is saved.
            if changed { outdated = true; return }
            sheet = latest
            problem = ""
            take(latest)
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
        guard await flush() else { throw APIError(message: status) }
        var body: [String: Any] = ["delta": delta, "confirmRemoval": confirmed]
        if let day { body["day"] = day }
        try await send("/rows", versioned(body))
    }

    func clear() async throws { try await send("/clear", versioned(["confirmClear": true])) }

    func export() async throws -> URL {
        guard await flush() else { throw APIError(message: status) }
        let scope = sheet?.scope ?? JSON()
        return try await API.shared.file(path("/export"), name: JSON.joined(scope.station, scope.account, scope.part, JSON(kind.uppercased()), JSON(month), by: "_") + ".xlsx")
    }

    private func versioned(_ body: [String: Any]) -> [String: Any] {
        body.merging(["revision": revision, "layoutRevision": layoutRevision]) { $1 }
    }

    private func send(_ suffix: String, _ body: [String: Any]) async throws {
        guard !busy else { throw APIError(message: "Wait for the report to finish saving.") }
        busy = true
        defer { busy = false }
        _ = try await API.shared.load(path(suffix), body: body)
        await load()
    }

    // MARK: Typing in the sheet (DA and WWH), saved by itself as on the website

    @Published private(set) var cells: [String: JSON] = [:]
    @Published private(set) var formats: [String: JSON] = [:]
    @Published private(set) var status = ""
    /// Someone else changed the same cells. Nothing more is sent until the person looks at the latest version.
    @Published private(set) var conflict = false
    @Published private(set) var changes: [JSON] = []
    @Published private(set) var canUndo = false
    @Published private(set) var canRedo = false
    private var computed: [String: Any] = [:]
    private var revision = 0
    private var layoutRevision = 0
    /// The server's values, sent along so that nobody's work is overwritten.
    private var base: [String: Any] = [:]
    private var pending: [String: Any] = [:]
    private var pendingFormats: [String: Any] = [:]
    private var timer: Task<Void, Never>?
    private var saving: Task<Bool, Never>?
    private var undone: [(address: String, before: Any, after: Any)] = []
    private var done: [(address: String, before: Any, after: Any)] = []
    private lazy var math = SheetMath()

    private var changed: Bool { !pending.isEmpty || !pendingFormats.isEmpty }
    private static func same(_ a: Any?, _ b: Any?) -> Bool { (a as? NSObject)?.isEqual(b) ?? (b == nil) }

    private func take(_ latest: JSON) {
        revision = latest.revision.int
        layoutRevision = latest.layoutRevision.int
        guard ["da", "wwh"].contains(kind) else { return }
        let raw = latest.cells.raw as? [String: Any] ?? [:]
        base = raw.mapValues { JSON($0).value.raw ?? "" }
        computed = math.load(raw) ?? latest.calculated.raw as? [String: Any] ?? [:]
        cells = raw.mapValues { JSON($0) }
        formats = (latest.formats.raw as? [String: Any] ?? [:]).mapValues { JSON($0) }
        changes = latest.history.list
        pending = [:]
        pendingFormats = [:]
        conflict = false
        (done, undone) = ([], [])
        (canUndo, canRedo) = (false, false)
        status = latest.updatedAt.exists ? "Saved by \(latest.updatedBy.text) · \(latest.updatedAt.pacificTime)" : "Shared report · Changes save automatically."
    }

    func shown(_ address: String) -> String {
        guard let cell = cells[address] else { return "" }
        return ReportCell.format(cell.formula.exists ? JSON(computed[address]) : cell.value, cell)
    }
    func number(_ address: String) -> Double {
        guard let cell = cells[address] else { return 0 }
        let value = cell.formula.exists ? JSON(computed[address]) : cell.value
        return (value.raw as? NSNumber)?.doubleValue ?? Double(value.text) ?? 0
    }
    func filled(_ address: String) -> Bool { cells[address].map { !ReportCell.isEmpty($0.value) } ?? false }

    /// `typing` saves while the person types: the whole text is then one step to undo.
    /// Throws what is wrong with the entry; the cell then stays as it was.
    func enter(_ address: String, _ typed: String, typing: Bool = false) throws {
        guard let cell = cells[address], cell.editable.bool else { throw APIError(message: "This cell cannot be edited.") }
        guard typed.count <= (cell.maxLength.exists ? cell.maxLength.int : 4000) else { throw APIError(message: "This text is too long.") }
        if cell.webOnly.bool, !typed.isEmpty, (Int(typed) ?? -1) < 0 { throw APIError(message: "Wheelchair counts must be non-negative whole numbers.") }
        let before = cell.value.raw ?? ""
        try put(address, typed)
        let after = cells[address]?.value.raw ?? ""
        guard !Self.same(before, after) else { return }
        if typing, let last = done.last, last.address == address { done[done.count - 1].after = after } else { done.append((address, before, after)) }
        undone = []
        (canUndo, canRedo) = (true, false)
        touched(address)
    }

    func undo() {
        guard let change = done.popLast(), (try? put(change.address, change.before)) != nil else { return }
        undone.append(change)
        stepped(change.address)
    }
    func redo() {
        guard let change = undone.popLast(), (try? put(change.address, change.after)) != nil else { return }
        done.append(change)
        stepped(change.address)
    }
    private func stepped(_ address: String) {
        (canUndo, canRedo) = (!done.isEmpty, !undone.isEmpty)
        touched(address)
    }

    func setFormat(_ address: String, _ key: String, _ value: Any) {
        guard cells[address]?.editable.bool == true else { return }
        var format = formats[address]?.raw as? [String: Any] ?? [:]
        format[key] = value
        formats[address] = JSON(format)
        pendingFormats[address] = format
        saveSoon()
    }

    private func put(_ address: String, _ value: Any) throws {
        let reply = try math.enter(address, value)
        var cell = cells[address]?.raw as? [String: Any] ?? [:]
        cell["value"] = reply.value.raw ?? ""
        cell["formula"] = reply.formula.raw
        computed = reply.computed.raw as? [String: Any] ?? computed
        cells[address] = JSON(cell)
    }

    private func touched(_ address: String) {
        let value = cells[address]?.value.raw ?? ""
        if Self.same(base[address], value) { pending[address] = nil } else { pending[address] = value }
        if !conflict { status = changed ? "Saving changes…" : "Changes restored." }
        saveSoon()
    }

    private func saveSoon(_ seconds: Double = 1) {
        timer?.cancel()
        guard changed, !conflict else { return }
        timer = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            if !Task.isCancelled { await self?.flush() }
        }
    }

    /// Sends what is not saved yet. False when something could not be saved.
    @discardableResult func flush() async -> Bool {
        while let running = saving { if await !running.value { return false } }
        guard changed else { return true }
        guard !conflict else { return false }
        // A task of its own, so leaving the page doesn't stop it.
        let task = Task { () -> Bool in
            let saved = await self.push()
            self.saving = nil
            return saved
        }
        saving = task
        guard await task.value else { return false }
        return await flush()
    }

    private func push() async -> Bool {
        let target = path(), sent = pending, sentFormats = pendingFormats
        var body: [String: Any] = ["revision": revision, "layoutRevision": layoutRevision, "values": sent, "baseValues": sent.reduce(into: [String: Any]()) { $0[$1.key] = base[$1.key] ?? "" }]
        if !sentFormats.isEmpty { body["formats"] = sentFormats }
        status = "Saving changes…"
        do {
            let result = try await API.shared.load(target, body: body)
            revision = result.revision.int
            for (address, value) in sent {
                base[address] = value
                if Self.same(pending[address], value) { pending[address] = nil }
            }
            for (address, format) in sentFormats where Self.same(pendingFormats[address], format) { pendingFormats[address] = nil }
            // What others saved meanwhile in other cells.
            for (address, value) in result.values.raw as? [String: Any] ?? [:] where sent[address] == nil && pending[address] == nil && cells[address]?.editable.bool == true && !Self.same(base[address], value) {
                try? put(address, value)
                base[address] = cells[address]?.value.raw ?? ""
            }
            changes = result.history.list
            status = "Saved by \(result.updatedBy.text) · \(result.updatedAt.pacificTime)"
            if outdated, !changed, !editing { outdated = false; Task { await load() } }
            return true
        } catch {
            status = error.localizedDescription
            let code = (error as? APIError)?.status
            if code == 409 { conflict = true } else if code != 400, code != 401, code != 403 { saveSoon(5) }
            return false
        }
    }

    /// Drops what could not be saved and shows the shared report again.
    func review() async {
        (pending, pendingFormats, conflict) = ([:], [:], false)
        await load()
    }

    /// Another month or airline, after the open one is saved.
    func show(month: String? = nil, part: String? = nil) async {
        guard await flush() else { return }
        if let month { self.month = month }
        if let part { self.part = part }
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
        guard state.revision.int != revision || linked else { return }
        if editing || changed || saving != nil { outdated = true } else { await load() }
    }
}
