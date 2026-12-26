import SwiftUI
import JavaScriptCore

/// The checklist questions, read from the website's has-pbb-data.js so the wording is always the same.
enum PBBQuestions {
    static func load() async -> [PBBItem] {
        #if DEBUG
        if Demo.argument != nil { return PBBQuestions.bundled }
        #endif
        if let latest = try? await API.shared.data("/has/has-pbb-data.js", signedIn: false), let items = parse(latest) { return items }
        guard let file = Bundle.main.url(forResource: "has-pbb-data", withExtension: "js", subdirectory: "Site"), let saved = try? Data(contentsOf: file) else { return [] }
        return parse(saved) ?? []
    }

    static func parse(_ script: Data) -> [PBBItem]? {
        guard let source = String(data: script, encoding: .utf8), let context = JSContext() else { return nil }
        context.evaluateScript(source)
        guard let text = context.evaluateScript("JSON.stringify(HAS_PBB_ITEMS)")?.toString(),
              let items = try? JSONDecoder().decode([PBBItem].self, from: Data(text.utf8)), !items.isEmpty else { return nil }
        return items
    }
}

typealias Stroke = [CGPoint]

/// Keeps the Jet Bridge screen in step with the server: opens, saves and follows the shared checklist.
@MainActor
final class PBBStore: ObservableObject {
    struct NoReport: Identifiable, Equatable {
        let id = UUID().uuidString.lowercased()
        var item: PBBItem
        var role: PBBRole
        var before: PBBRecord
    }

    @Published var logic: PBBLogic?
    @Published var loadError = ""
    @Published var status = ""
    @Published var feedback = ""
    @Published var feedbackIsError = false
    @Published var busy = false
    @Published var strokes: [Stroke] = []
    @Published var finalChecked = false
    @Published var noReport: NoReport?
    @Published var signHint = false
    @Published var document: URL?

    private let api = API.shared
    private var items: [PBBItem] = []
    private var scope: Workspace?
    private var stream: Task<Void, Never>?
    private var clock: Task<Void, Never>?
    private var hadGate = false

    // MARK: Loading

    private func path(_ path: String, _ scope: Workspace?) -> String {
        guard let scope else { return "/has-pbb-api" + path }
        var query = URLComponents()
        query.queryItems = [URLQueryItem(name: "station", value: scope.station), URLQueryItem(name: "account", value: scope.account)]
        let text = (query.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B")
        return "/has-pbb-api" + path + (path.contains("?") ? "&" : "?") + text
    }
    private func path(_ path: String) -> String { self.path(path, scope) }

    func load() async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        loadError = ""
        do {
            if items.isEmpty { items = await PBBQuestions.load() }
            guard !items.isEmpty else { throw APIError(message: "Unable to load the checklist questions. Check your connection and retry.") }
            let saved = UserDefaults.standard.data(forKey: "pbb-scope").flatMap { try? JSONDecoder().decode(Workspace.self, from: $0) }
            let first = try await api.get(PBBContext.self, path("/context", nil))
            let options = PBBLogic.accountOptions(first)
            guard let next = options.first(where: { $0 == saved }) ?? options.first(where: { $0 == first.employee.scope }) ?? options.first else {
                throw APIError(message: "No business account assigned. Ask an administrator to add an account.")
            }
            try await open(next)
        } catch { loadError = error.localizedDescription }
    }

    private func open(_ next: Workspace) async throws {
        async let contextReply = api.get(PBBContext.self, path("/context", next))
        async let recordsReply = api.get([PBBRecord].self, path("/records", next))
        let (context, records) = try await (contextReply, recordsReply)
        stream?.cancel()
        scope = context.employee.scope
        UserDefaults.standard.set(try? JSONEncoder().encode(scope), forKey: "pbb-scope")
        var fresh = PBBLogic(items: items, context: context)
        fresh.records = records
        resetWork()
        let known = fresh.flightOptions.map(\.flightNo)
        var flight = UserDefaults.standard.string(forKey: flightKey(context)) ?? ""
        if flight.isEmpty, context.gateLocks.count == 1 { flight = context.gateLocks[0].flightNo }
        fresh.flightNo = flight
        if !known.contains(flight), fresh.heldGate == nil { flight = "" }
        fresh.selectFlight(flight)
        logic = fresh
        hadGate = fresh.heldGate != nil
        if let unfinished = fresh.resumable { resume(unfinished) } else { connect() }
        startClock()
    }

    private func flightKey(_ context: PBBContext) -> String {
        ["pbb-flight", context.employee.station, context.employee.account, context.employee.id].joined(separator: ":")
    }

    private func resetWork() {
        strokes = []
        finalChecked = false
        signHint = false
        noReport = nil
        feedback = ""
        feedbackIsError = false
    }

    func switchAccount(_ next: Workspace) async {
        guard !busy, next != scope else { return }
        busy = true
        defer { busy = false }
        do { try await open(next) } catch { status = error.localizedDescription }
    }

    /// Runs one request from the gate screen, showing its error on the status line.
    private func perform(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do { try await work() } catch { status = error.localizedDescription }
    }

    // MARK: Gate screen

    func confirmGate() async {
        await perform {
            guard let logic, logic.canConfirmGate, logic.heldGate == nil else { return }
            let state = try await api.get(PBBGateState.self, path("/gate"), body: ["flightNo": logic.flightNo, "gate": logic.gate, "role": logic.role.rawValue])
            self.logic?.acceptGates(state)
            hadGate = true
            UserDefaults.standard.set(logic.flightNo, forKey: flightKey(logic.context))
            status = "Gate locked for this flight. Everyone who selects it sees this gate."
        }
    }

    func clearGate() async {
        await perform {
            guard let logic else { return }
            let state = try await api.get(PBBGateState.self, path("/gate/clear"), body: ["flightNo": logic.flightNo])
            self.logic?.acceptGates(state)
            self.logic?.gate = ""
            hadGate = false
            status = "Gate number cleared"
        }
    }

    func openBridge(_ bridge: String) async {
        await perform {
            guard let logic, logic.heldGate != nil else { return }
            let record = try await api.get(PBBRecord.self, path("/records"), body: [
                "flightNo": logic.flightNo, "gate": logic.gate, "bridge": bridge, "role": logic.role.rawValue,
                "type": logic.operation.checklistType, "movement": logic.operation.rawValue,
            ])
            resetWork()
            apply(record)
            connect(record.id)
            status = "Shared checklist opened"
        }
    }

    func resetBridge(_ record: PBBRecord) async {
        await perform {
            guard let role = logic?.role else { return }
            _ = try await api.data(path("/records/" + record.id + "/reset"), body: ["role": role.rawValue, "revision": record.revision])
            logic?.records = try await api.get([PBBRecord].self, path("/records"))
            status = "\(record.operation.label) \(record.bridge) \(role.title) checks reset. Restart the checks."
        }
    }

    func resume(_ item: PBBLogic.Unfinished) {
        resetWork()
        logic?.role = item.role
        logic?.selectFlight(item.record.flightNo)
        apply(item.record)
        connect(item.record.id)
    }

    func leave() async {
        await perform {
            let records = try await api.get([PBBRecord].self, path("/records"))
            resetWork()
            logic?.record = nil
            logic?.records = records
            let flight = logic?.flightNo ?? ""
            logic?.selectFlight(flight)
            connect()
        }
    }

    // MARK: Open checklist

    private func apply(_ next: PBBRecord) {
        guard let result = logic?.apply(next) else { return }
        let title = logic?.role.title ?? ""
        switch result {
        case .ignored, .updated: break
        case .reset:
            strokes = []
            finalChecked = false
            noReport = nil
            status = next.resetBy?.isEmpty == false ? "\(title) checks were reset; restart the checks." : "Gate changed. Checklist cleared; restart the checks."
        case .takenOver(let name):
            resetWork()
            status = "\(name) took over the \(title) role on this checklist. You have left it."
            connect()
        }
    }

    private func sameRun(_ record: PBBRecord?, _ before: PBBRecord, _ role: PBBRole) -> Bool {
        record?.id == before.id && record?.runToken(role) == before.runToken(role)
    }

    private func reload(_ id: String) async throws -> PBBRecord { try await api.get(PBBRecord.self, path("/records/" + id), timeout: 8) }

    /// Sends one step. On a bad connection the buttons come back after 20 seconds at most, or longer with a photo. If somebody else saved first, it checks that this answer still applies and retries once.
    private func send(_ action: String, _ fields: [String: Any] = [:], item: PBBItem? = nil, value: PBBAnswer? = nil, reportId: String? = nil) async -> Bool {
        guard !busy, let role = logic?.role, let before = logic?.record else { return false }
        busy = true
        defer { busy = false }
        feedback = "Saving…"
        feedbackIsError = false
        var body = fields
        body["action"] = action
        body["role"] = role.rawValue
        if let item, let value { body["itemId"] = item.id; body["value"] = value.json }

        func answers(_ record: PBBRecord) -> [PBBAnswer?] { (item?.answerIds ?? []).map { record.answers[role.rawValue]?[$0] } }
        func post(_ revision: Int) async throws -> PBBRecord {
            var sent = body
            sent["revision"] = revision
            return try await api.get(PBBRecord.self, path("/records/" + before.id), body: sent, timeout: body["evidence"] == nil ? 12 : 30)
        }
        func alreadySaved(_ latest: PBBRecord) -> Bool {
            guard sameRun(latest, before, role) else { return false }
            if action == "sign" { return latest.signature(role)?.employeeId == logic?.context.employee.id }
            guard let item, let value else { return false }
            return answers(latest).allSatisfy { $0 == value } && (value != .no || latest.evidence?[role.rawValue]?[item.id]?.reportId == reportId)
        }

        do {
            let result: PBBRecord
            do { result = try await post(before.revision) }
            catch let failure {
                guard let latest = try? await reload(before.id) else { throw failure }
                apply(latest)
                let bridgeUnchanged = role == .spotter || (latest.movingAt == nil) == (before.movingAt == nil) && (latest.dockedAt == nil) == (before.dockedAt == nil)
                if alreadySaved(latest) { result = latest }
                else if item != nil, failure.localizedDescription.contains("Checklist changed"), sameRun(latest, before, role), answers(latest) == answers(before),
                        latest.signature(role) == nil, latest.completedAt == nil, bridgeUnchanged {
                    result = try await post(latest.revision)
                } else { throw failure }
            }
            apply(result)
            if let item, sameRun(logic?.record, before, role), logic?.role == role { logic?.advance(past: item.id) }
            feedback = ""
            status = sameRun(logic?.record, before, role) ? "Saved · Shared live" : status
            return true
        } catch {
            feedback = error.localizedDescription
            feedbackIsError = true
            return false
        }
    }

    func answer(_ item: PBBItem, _ value: PBBAnswer) async {
        if value == .no {
            guard let logic, let record = logic.record, !busy else { return }
            noReport = NoReport(item: item, role: logic.role, before: record)
        } else { _ = await send("answer", item: item, value: value) }
    }

    /// Returns an error to show on the report form, or nil when it was saved.
    func submit(_ report: NoReport, photo: String, reason: String) async -> String? {
        guard logic?.role == report.role, sameRun(logic?.record, report.before, report.role),
              logic?.record?.answers[report.role.rawValue]?[report.item.id] == report.before.answers[report.role.rawValue]?[report.item.id] else {
            return "Checklist changed. Close this report and check the latest question."
        }
        let evidence: [String: Any] = ["photo": photo, "reason": reason, "reportId": report.id]
        guard await send("answer", ["evidence": evidence], item: report.item, value: .no, reportId: report.id) else {
            return feedback.isEmpty ? "Unable to save. Please try again." : feedback
        }
        noReport = nil
        return nil
    }

    func setReady(_ ready: Bool) async { _ = await send("ready", ["value": ready]) }

    func startMovement() async {
        if logic?.record?.isReady(.driver) != true { guard await send("ready", ["value": true]) else { return } }
        _ = await send("move")
    }

    func dock() async {
        guard let record = logic?.record else { return }
        if record.kind != "departure", record.answers["driver"]?["floor"] != .yes, let floor = items.first(where: { $0.id == "floor" }) {
            guard await send("answer", item: floor, value: .yes) else { return }
        }
        _ = await send("dock")
    }

    func sign() async {
        guard let role = logic?.role, let record = logic?.record else { return }
        let drawn = strokes.filter { $0.count > 1 }
        guard !drawn.isEmpty else { signHint = true; return }
        if role == .spotter, !record.isReady(.spotter) { guard await send("ready", ["value": true]) else { return } }
        var fields: [String: Any] = ["strokes": drawn.map { $0.map { [Double($0.x), Double($0.y)] } }]
        if role == .driver { fields["finalConfirmed"] = finalChecked }
        if await send("sign", fields) { strokes = []; finalChecked = false; signHint = false }
    }

    func retryDelivery() async {
        await perform {
            guard let id = logic?.record?.id else { return }
            apply(try await api.get(PBBRecord.self, path("/records/" + id + "/retry"), body: [:]))
        }
    }

    func openPDF() async {
        await perform {
            guard let record = logic?.record else { return }
            document = try await api.file(path("/records/" + record.id + "/pdf"), name: "PBB_\(record.operation.rawValue)_\(record.flightNo)_\(record.date)_\(record.bridge).pdf")
        }
    }

    // MARK: Live updates

    private func connect(_ id: String? = nil) {
        stream?.cancel()
        let requested = scope
        stream = Task { [weak self] in
            while !Task.isCancelled {
                await self?.follow(id, requested)
                // The live connection dropped: ask every three seconds, and try it again after half a minute.
                for _ in 0..<10 {
                    guard !Task.isCancelled else { return }
                    await self?.poll(id, requested)
                    try? await Task.sleep(nanoseconds: 3_000_000_000)
                }
            }
        }
    }

    private func follow(_ id: String?, _ requested: Workspace?) async {
        do {
            var event = ""
            for try await line in try await api.lines(path("/stream" + (id.map { "?id=" + $0 } ?? ""))) {
                guard !Task.isCancelled, requested == scope else { return }
                if line.hasPrefix("event: ") { event = String(line.dropFirst(7)) }
                else if line.hasPrefix("data: ") { receive(event, Data(line.dropFirst(6).utf8), id) }
                if status.isEmpty || status.hasPrefix("Connection interrupted") { status = "Live" }
            }
        } catch {}
    }

    private func receive(_ event: String, _ data: Data, _ id: String?) {
        let decoder = JSONDecoder()
        switch event {
        case "gates":
            if let state = try? decoder.decode(PBBGateState.self, from: data) { receiveGates(state) }
        case "expired":
            guard let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], let expired = object["id"] as? String, logic?.record?.id == expired else { return }
            closeRecord("Incomplete checklist deleted after 2 hours. Start a new checklist.")
        case "state":
            if id != nil { if let record = try? decoder.decode(PBBRecord.self, from: data), logic?.record?.id == record.id { apply(record) } }
            else if logic?.record == nil, let records = try? decoder.decode([PBBRecord].self, from: data) { logic?.records = records }
        default: break
        }
    }

    private func closeRecord(_ text: String) {
        let id = logic?.record?.id
        resetWork()
        logic?.record = nil
        logic?.records.removeAll { $0.id == id }
        status = text
        connect()
    }

    private func receiveGates(_ state: PBBGateState) {
        logic?.acceptGates(state)
        hadGate = logic?.heldGate != nil
    }

    private func poll(_ id: String?, _ requested: Workspace?) async {
        do {
            let context = try await api.get(PBBContext.self, path("/context"))
            guard !Task.isCancelled, requested == scope else { return }
            receiveGates(PBBGateState(gateLocks: context.gateLocks, serverTime: context.serverTime, gateEpoch: context.gateEpoch, gateRevision: context.gateRevision))
            if let id {
                let record = try await reload(id)
                guard !Task.isCancelled else { return }
                if let shown = logic?.record, shown.id == id, record.revision > shown.revision { apply(record) }
            } else {
                let records = try await api.get([PBBRecord].self, path("/records"))
                guard !Task.isCancelled else { return }
                if logic?.record == nil, logic?.records != records { logic?.records = records }
            }
            if status.isEmpty || status.hasPrefix("Connection interrupted") { status = "Live" }
        } catch let error as APIError where error.status == 404 && id != nil {
            if !Task.isCancelled { closeRecord("This checklist is no longer available. Start a new checklist.") }
        } catch { if !Task.isCancelled { status = "Connection interrupted. Retrying…" } }
    }

    private func startClock() {
        clock?.cancel()
        clock = Task { [weak self] in
            var ticks = 0
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 5_000_000_000)
                guard !Task.isCancelled, let self else { return }
                self.expireGate()
                ticks += 1
                if ticks % 6 == 0 { await self.refresh() }
            }
        }
    }

    private func expireGate() {
        guard hadGate, let logic, logic.record == nil, logic.heldGate == nil else { return }
        hadGate = false
        self.logic?.gate = ""
        status = "Gate number cleared after 8 hours. Confirm the gate again."
    }

    private func refresh() async {
        guard !busy, let shown = logic?.context, let requested = scope else { return }
        do {
            let latest = try await api.get(PBBContext.self, path("/context"))
            guard requested == scope, !busy, logic != nil else { return }
            if latest.employee.scope != shown.employee.scope || latest.date != shown.date {
                if logic?.record == nil { try await open(latest.employee.scope) }
                return
            }
            guard logic?.acceptGates(PBBGateState(gateLocks: latest.gateLocks, serverTime: latest.serverTime, gateEpoch: latest.gateEpoch, gateRevision: latest.gateRevision)) == true else { return }
            logic?.context = latest
            if let logic, logic.record == nil, !logic.flightNo.isEmpty, logic.heldGate == nil, !logic.flightOptions.contains(where: { $0.flightNo == logic.flightNo }) { self.logic?.selectFlight("") }
            hadGate = logic?.heldGate != nil
        } catch let error as APIError where error.status == 403 {
            stop()
            logic = nil
            await load()
        } catch {}
    }

    /// Back in the app: reconnect at once instead of waiting for the old connection to time out.
    func returned() async {
        guard logic != nil else { if !loadError.isEmpty { await load() }; return }
        connect(logic?.record?.id)
        startClock()
        await refresh()
    }

    func stop() {
        stream?.cancel()
        clock?.cancel()
    }
}
