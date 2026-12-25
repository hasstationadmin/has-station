import Foundation

// Jet Bridge data and rules, the same as the website's has-pbb-client.js.
// Foundation only, so the rules can be checked without an iPhone.

enum PBBAnswer: Codable, Equatable {
    case yes, no, notApplicable

    init(from decoder: Decoder) throws {
        let value = try decoder.singleValueContainer()
        if let flag = try? value.decode(Bool.self) { self = flag ? .yes : .no; return }
        if try value.decode(String.self) == "na" { self = .notApplicable; return }
        throw DecodingError.dataCorruptedError(in: value, debugDescription: "Unknown answer")
    }

    func encode(to encoder: Encoder) throws {
        var value = encoder.singleValueContainer()
        switch self {
        case .yes: try value.encode(true)
        case .no: try value.encode(false)
        case .notApplicable: try value.encode("na")
        }
    }

    /// The value the server expects.
    var json: Any {
        switch self {
        case .yes: return true
        case .no: return false
        case .notApplicable: return "na"
        }
    }
}

enum PBBRole: String, Codable, CaseIterable {
    case spotter, driver
    var title: String { self == .driver ? "Driver" : "Spotter" }
}

enum PBBMovement: String, Codable {
    case arrival, towOff = "tow-off", towIn = "tow-in", departure

    var label: String {
        switch self {
        case .arrival: return "Arrival"
        case .towOff: return "Tow Off"
        case .towIn: return "Tow In"
        case .departure: return "Departure"
        }
    }
    var isOutbound: Bool { self == .towIn || self == .departure }
    /// Tow Off retracts the bridge, so it uses the departure questions; Tow In uses the arrival ones.
    var checklistType: String { self == .towOff || self == .departure ? "departure" : "arrival" }
    var isTow: Bool { self == .towOff || self == .towIn }
}

struct Workspace: Codable, Equatable, Hashable, Identifiable {
    var station: String
    var account: String
    var label: String { station + " / " + account }
    var id: String { label }
}

struct PBBItem: Codable, Equatable, Identifiable {
    var id: String
    var role: String
    var phase: String
    var text: String
    var photo: String
    var na: Bool?
    var type: String?
    var accountOnly: String?
    var hidden: Bool?
    var linkedAnswers: [String]?
    var answerIds: [String] { [id] + (linkedAnswers ?? []) }
}

struct PBBSignature: Codable, Equatable {
    var employeeId: String?
    var name: String?
}

struct PBBEvidence: Codable, Equatable {
    var reportId: String?
    var reason: String?
    var photo: String?
}

struct PBBTakeover: Codable, Equatable {
    var role: String
    var toName: String?
}

struct PBBDelivery: Codable, Equatable {
    var status: String?
    var error: String?
}

struct PBBRecord: Codable, Equatable, Identifiable {
    var id: String
    var station: String
    var account: String
    var date: String
    var flightNo: String
    var gate: String
    var bridge: String
    var type: String?
    var movement: String?
    var revision: Int
    var updatedAt: String?
    var completedAt: String?
    var movingAt: String?
    var dockedAt: String?
    var resetToken: String?
    var resetBy: String?
    var roleTokens: [String: String]?
    var answers: [String: [String: PBBAnswer]]
    var ready: [String: Bool?]
    var owners: [String: String]
    var signatures: [String: PBBSignature]
    var evidence: [String: [String: PBBEvidence]]?
    var takeovers: [PBBTakeover]?
    var delivery: PBBDelivery?
    var discordDelivery: PBBDelivery?
    var daTimeSync: PBBDelivery?
    var blockTime: String?

    var kind: String { type ?? "arrival" }
    var operation: PBBMovement { PBBMovement(rawValue: movement ?? kind) ?? .arrival }
    func signature(_ role: PBBRole) -> PBBSignature? { signatures[role.rawValue] }
    func owner(_ role: PBBRole) -> String? { owners[role.rawValue] }
    func isReady(_ role: PBBRole) -> Bool { (ready[role.rawValue] ?? nil) == true }
    /// A reset clears one role only, so each role has its own run token.
    func runToken(_ role: PBBRole) -> String { roleTokens?[role.rawValue] ?? resetToken ?? "" }
}

struct PBBLeg: Codable, Equatable {
    var flightNo: String?
}

struct PBBPair: Codable, Equatable {
    var inbound: PBBLeg
    var outbound: PBBLeg
    func flight(outbound isOutbound: Bool) -> String { ((isOutbound ? outbound : inbound).flightNo ?? "") }
}

struct PBBGateLock: Codable, Equatable {
    var flightNo: String
    var gate: String
    var expiresAt: String
}

struct PBBEmployee: Codable, Equatable {
    var id: String
    var name: String
    var displayName: String?
    var station: String
    var account: String
    var pbbId: String
    var pbbExpiry: String
    var pbbMscId: String
    var pbbMscExpiry: String
    var driver: Bool
    var spotter: Bool
    var scope: Workspace { Workspace(station: station, account: account) }
}

struct PBBContext: Codable, Equatable {
    var accounts: [Workspace]?
    var employee: PBBEmployee
    var date: String
    var canConfigure: Bool?
    var canModifyFlights: Bool?
    var dashboard: Bool?
    var defaultFlights: [String]?
    var flightSchedule: [PBBPair]?
    var gateLocks: [PBBGateLock]
    var serverTime: String
    var gateEpoch: String?
    var gateRevision: Int?
}

struct PBBGateState: Codable {
    var gateLocks: [PBBGateLock]
    var serverTime: String
    var gateEpoch: String?
    var gateRevision: Int?
}

struct PBBFlightOption: Equatable, Hashable, Identifiable {
    var flightNo: String
    var outbound: Bool
    var label: String
    var id: String { (outbound ? "outbound:" : "inbound:") + flightNo }
}

struct PBBLicense: Equatable {
    var terminal: String?      // nil: the LAX gate is not recognized
    var id: String
    var expiry: String
    var training = false
    func valid(on date: String) -> Bool { !id.isEmpty && !expiry.isEmpty && expiry >= date }
}

enum PBBLicenses {
    static let trainingStations: Set<String> = ["IAH", "ATL", "DFW", "AUS"]
    static let trainingID = "TRAINING-CONFIRMED"
    static let trainingExpiry = "9999-12-31"

    static func isTrainingStation(_ station: String) -> Bool {
        trainingStations.contains(station.trimmingCharacters(in: .whitespaces).uppercased())
    }

    private static func certificate(_ e: PBBEmployee, _ name: String) -> PBBLicense {
        if isTrainingStation(e.station) && name.isEmpty {
            let confirmed = e.pbbId == trainingID && e.pbbExpiry == trainingExpiry
            return PBBLicense(terminal: name, id: confirmed ? trainingID : "", expiry: confirmed ? trainingExpiry : "", training: true)
        }
        return name == "MSC"
            ? PBBLicense(terminal: name, id: e.pbbMscId, expiry: e.pbbMscExpiry)
            : PBBLicense(terminal: name, id: e.pbbId, expiry: e.pbbExpiry)
    }

    static func terminal(_ station: String, _ gate: String) -> String? {
        guard station == "LAX" else { return "" }
        var digits = gate.trimmingCharacters(in: .whitespaces).uppercased()
        if let last = digits.last, last.isASCII, last.isLetter { digits.removeLast() }
        guard !digits.isEmpty, digits.allSatisfy({ $0.isASCII && $0.isNumber }), let number = Int(digits) else { return nil }
        return (201...225).contains(number) ? "MSC" : "TBIT"
    }

    static func all(_ e: PBBEmployee) -> [PBBLicense] {
        e.station == "LAX" ? [certificate(e, "TBIT"), certificate(e, "MSC")] : [certificate(e, "")]
    }

    static func forGate(_ e: PBBEmployee, _ gate: String) -> PBBLicense {
        guard let name = terminal(e.station, gate) else { return PBBLicense(terminal: nil, id: "", expiry: "") }
        return certificate(e, name)
    }

    /// "expired", "warning" (expires within `months`) or "".
    static func status(_ expiry: String, today: String, months: Int = 1) -> String {
        guard expiry.count == 10, today.count == 10 else { return "" }
        if expiry < today { return "expired" }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        let format = DateFormatter()
        format.calendar = calendar
        format.timeZone = calendar.timeZone
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy-MM-dd"
        guard let start = format.date(from: today), let cutoff = calendar.date(byAdding: .month, value: months, to: start) else { return "" }
        return expiry < format.string(from: cutoff) ? "warning" : ""
    }
}

struct PBBLicenseLine: Equatable {
    enum Level { case normal, warning, invalid }
    var text: String
    var level: Level
}

enum ServerDate {
    static func parse(_ text: String?) -> Date? {
        guard let text else { return nil }
        let format = ISO8601DateFormatter()
        format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = format.date(from: text) { return date }
        format.formatOptions = [.withInternetDateTime]
        return format.date(from: text)
    }
}

/// Everything the Jet Bridge screen decides from the server's data, without any drawing or network.
struct PBBLogic {
    struct Step: Equatable { var label: String; var done: Bool }

    var items: [PBBItem] = []
    var context: PBBContext
    var records: [PBBRecord] = []
    var record: PBBRecord?
    var role: PBBRole = .spotter
    var operation: PBBMovement = .arrival
    var flightNo = ""
    var gate = ""
    var towExpanded = false
    /// Server time minus this iPhone's time.
    var serverOffset: TimeInterval = 0
    private var cursors: [String: Int] = [:]

    init(items: [PBBItem], context: PBBContext) {
        self.items = items
        self.context = context
        setServerTime(context.serverTime)
        role = context.employee.driver ? .driver : .spotter
        towExpanded = context.employee.station == "LAX" && context.employee.account == "FJ"
    }

    mutating func setServerTime(_ text: String) {
        if let server = ServerDate.parse(text) { serverOffset = server.timeIntervalSinceNow }
    }
    var serverNow: Date { Date().addingTimeInterval(serverOffset) }

    // MARK: Accounts

    static func accountOptions(_ context: PBBContext) -> [Workspace] {
        let list = (context.accounts?.isEmpty == false) ? context.accounts! : [context.employee.scope]
        let headquarters: Set<String> = ["HQ", "HEADQUARTER", "HEADQUARTERS"]
        return list.filter { scope in
            let parts = [scope.station, scope.account].map { $0.trimmingCharacters(in: .whitespaces).uppercased() }
            return !parts.contains(where: headquarters.contains) && !(scope.station == "LAX" && ["CBS", "OPS"].contains(scope.account))
        }
    }

    // MARK: Flights and gate

    var flightOptions: [PBBFlightOption] {
        func number(_ text: String) -> String {
            var value = text.trimmingCharacters(in: .whitespaces).uppercased()
            for suffix in ["(A)", "(D)"] where value.hasSuffix(suffix) { value = String(value.dropLast(3)) }
            return value.trimmingCharacters(in: .whitespaces)
        }
        var options: [String: PBBFlightOption] = [:]
        for pair in context.flightSchedule ?? [] {
            let same = !number(pair.flight(outbound: false)).isEmpty && number(pair.flight(outbound: false)) == number(pair.flight(outbound: true))
            for outbound in [false, true] {
                let flight = pair.flight(outbound: outbound)
                guard !flight.isEmpty else { continue }
                let option = PBBFlightOption(flightNo: flight, outbound: outbound, label: flight + (same ? (outbound ? "(D)" : "(A)") : ""))
                options[option.id] = option
            }
        }
        if options.isEmpty {
            for flight in context.defaultFlights ?? [] {
                for outbound in [false, true] {
                    let option = PBBFlightOption(flightNo: flight, outbound: outbound, label: flight + (outbound ? "(D)" : "(A)"))
                    options[option.id] = option
                }
            }
        }
        return options.values.sorted { $0.flightNo == $1.flightNo ? !$0.outbound && $1.outbound : $0.flightNo < $1.flightNo }
    }

    var selectedOption: PBBFlightOption? {
        flightOptions.first { $0.flightNo == flightNo && $0.outbound == operation.isOutbound }
    }

    var heldGate: PBBGateLock? {
        let now = serverNow
        return context.gateLocks.first { $0.flightNo == flightNo && (ServerDate.parse($0.expiresAt) ?? .distantPast) > now }
    }

    var towAvailable: Bool {
        (context.flightSchedule ?? []).contains { pair in
            let flights = [pair.flight(outbound: false), pair.flight(outbound: true)]
            return (flightNo.isEmpty || flights.contains(flightNo)) && flights.contains { !$0.isEmpty }
        }
    }

    var movementOptions: [PBBMovement] {
        towExpanded && towAvailable ? [.arrival, .towOff, .towIn, .departure] : [.arrival, .departure]
    }

    private mutating func leaveTow() {
        if operation.isTow { operation = operation == .towOff ? .arrival : .departure }
    }

    mutating func toggleTow() {
        guard towAvailable else { return }
        towExpanded.toggle()
        if !towExpanded { leaveTow() }
    }

    mutating func selectFlight(_ flight: String) {
        flightNo = flight.trimmingCharacters(in: .whitespaces).uppercased()
        let pairs = context.flightSchedule ?? []
        if !pairs.contains(where: { $0.flight(outbound: operation.isOutbound) == flightNo }) {
            if pairs.contains(where: { $0.flight(outbound: false) == flightNo }) { operation = .arrival }
            else if pairs.contains(where: { $0.flight(outbound: true) == flightNo }) { operation = .departure }
        }
        if !towAvailable { towExpanded = false; leaveTow() }
        gate = heldGate?.gate ?? ""
    }

    mutating func select(_ option: PBBFlightOption?) {
        guard let option else { selectFlight(""); return }
        if operation.isOutbound != option.outbound { operation = option.outbound ? .departure : .arrival }
        selectFlight(option.flightNo)
    }

    mutating func selectOperation(_ next: PBBMovement) {
        guard next != operation else { return }
        let pairs = context.flightSchedule ?? []
        let pair = pairs.first { [$0.flight(outbound: false), $0.flight(outbound: true)].contains(flightNo) } ?? pairs.first
        operation = next
        let candidates = [pair?.flight(outbound: next.isOutbound), pairs.first?.flight(outbound: next.isOutbound), flightNo]
        selectFlight(candidates.compactMap { $0 }.first { !$0.isEmpty } ?? flightNo)
    }

    /// Returns false when the update is older than what is already shown.
    @discardableResult
    mutating func acceptGates(_ state: PBBGateState) -> Bool {
        if let epoch = state.gateEpoch, epoch == context.gateEpoch, (state.gateRevision ?? 0) < (context.gateRevision ?? 0) { return false }
        let previous = heldGate
        context.gateEpoch = state.gateEpoch
        context.gateRevision = state.gateRevision
        context.gateLocks = state.gateLocks
        context.serverTime = state.serverTime
        setServerTime(state.serverTime)
        guard record == nil else { return true }
        if flightNo.isEmpty, state.gateLocks.count == 1, flightOptions.contains(where: { $0.flightNo == state.gateLocks[0].flightNo }) {
            selectFlight(state.gateLocks[0].flightNo)
        }
        if let held = heldGate { gate = held.gate } else if previous != nil { gate = "" }
        return true
    }

    static func cleanGate(_ text: String) -> String {
        String(text.uppercased().filter { $0.isASCII && ($0.isNumber || $0.isLetter) }.prefix(20))
    }

    // MARK: Qualification

    var canDrive: Bool {
        let e = context.employee
        guard e.driver else { return false }
        return gate.isEmpty
            ? PBBLicenses.all(e).contains { $0.valid(on: context.date) }
            : PBBLicenses.forGate(e, gate).valid(on: context.date)
    }
    func qualified(_ role: PBBRole) -> Bool { role == .driver ? context.employee.driver : context.employee.spotter }
    var canConfirmGate: Bool { !gate.isEmpty && !flightNo.isEmpty && (role == .driver ? canDrive : context.employee.spotter) }

    var licenseLines: [PBBLicenseLine] {
        guard role == .driver else { return [] }
        let e = context.employee
        let chosenGate = record?.gate ?? gate
        let licenses = chosenGate.isEmpty
            ? PBBLicenses.all(e).filter { $0.terminal != "MSC" || !$0.id.isEmpty }
            : [PBBLicenses.forGate(e, chosenGate)]
        let contact = "Please contact your Business Manager or Supervisor"
        return licenses.map { license in
            guard let terminal = license.terminal else {
                return PBBLicenseLine(text: "Unrecognized LAX gate. Cannot drive PBB.", level: .invalid)
            }
            if license.training {
                return license.id.isEmpty
                    ? PBBLicenseLine(text: "Training completion not confirmed. Cannot drive PBB. \(contact).", level: .invalid)
                    : PBBLicenseLine(text: "Training completion confirmed.", level: .normal)
            }
            let prefix = terminal.isEmpty ? "" : terminal + " · "
            if license.id.isEmpty {
                return PBBLicenseLine(text: prefix + "No PBB ID on file. Cannot drive PBB. \(contact) to enter your PBB information.", level: chosenGate.isEmpty ? .warning : .invalid)
            }
            if license.expiry.isEmpty {
                return PBBLicenseLine(text: prefix + "PBB ID \(license.id) · Missing PBB validity date. Cannot drive PBB. \(contact) to enter your PBB information.", level: .invalid)
            }
            if PBBLicenses.status(license.expiry, today: context.date) == "expired" {
                return PBBLicenseLine(text: prefix + "PBB ID \(license.id) · Expired \(license.expiry) — PBB qualification expired. Cannot drive PBB.", level: .invalid)
            }
            let soon = PBBLicenses.status(license.expiry, today: context.date, months: 3) == "warning"
            return PBBLicenseLine(text: prefix + "PBB ID \(license.id) · Valid to \(license.expiry)" + (soon ? " · Expire Soon" : ""), level: soon ? .warning : .normal)
        }
    }

    // MARK: Bridges

    func bridgeRecord(_ bridge: String) -> PBBRecord? {
        records.first { $0.flightNo == flightNo && $0.bridge == bridge && $0.operation == operation }
    }
    func bridgeDone(_ bridge: String) -> Bool { bridgeRecord(bridge)?.signature(role) != nil }
    func bridgeInProgress(_ bridge: String) -> Bool {
        guard let r = bridgeRecord(bridge) else { return false }
        return r.completedAt == nil && r.signature(role) == nil && r.owner(role) != nil
    }

    struct Unfinished: Equatable, Identifiable {
        var record: PBBRecord
        var role: PBBRole
        var id: String { record.id + role.rawValue }
    }
    /// Checklists this employee started but has not signed, latest first.
    var unfinished: [Unfinished] {
        let me = context.employee.id
        return records.flatMap { r in
            [PBBRole.driver, .spotter].filter { x in
                qualified(x) && r.completedAt == nil && r.owner(x) == me && r.signature(x) == nil
                    && (!(r.answers[x.rawValue] ?? [:]).isEmpty || x == .driver && r.movingAt != nil)
            }.map { Unfinished(record: r, role: $0) }
        }.sorted { ($0.record.updatedAt ?? "") > ($1.record.updatedAt ?? "") }
    }
    /// One left within the last three hours opens by itself.
    var resumable: Unfinished? {
        unfinished.first { serverNow.timeIntervalSince(ServerDate.parse($0.record.updatedAt) ?? .distantPast) < 3 * 3600 }
    }

    // MARK: Questions

    func questions(_ phase: String) -> [PBBItem] {
        guard let r = record else { return [] }
        let account = r.account.trimmingCharacters(in: .whitespaces).uppercased()
        return items.filter {
            ($0.accountOnly == nil || $0.accountOnly == account) && ($0.type ?? "arrival") == r.kind
                && $0.role == role.rawValue && $0.phase == phase && $0.hidden != true
        }
    }

    func answer(_ item: PBBItem, in other: PBBRecord? = nil) -> PBBAnswer? {
        guard let r = other ?? record else { return nil }
        let values = item.answerIds.map { r.answers[role.rawValue]?[$0] }
        if values.contains(.some(.no)) { return .no }
        if values.allSatisfy({ $0 == .notApplicable }) { return .notApplicable }
        return values.allSatisfy { $0 == .yes || $0 == .notApplicable } ? .yes : nil
    }
    private func answered(_ item: PBBItem) -> Bool {
        let value = answer(item)
        return value == .yes || value == .notApplicable
    }
    func complete(_ phase: String) -> Bool { questions(phase).allSatisfy(answered) }

    private func cursorKey(_ phase: String) -> String {
        [record?.id ?? "", record?.runToken(role) ?? "", role.rawValue, phase].joined(separator: ":")
    }
    private func cursor(_ phase: String) -> Int {
        if let saved = cursors[cursorKey(phase)] { return saved }
        let list = questions(phase)
        return list.firstIndex { answer($0) == nil } ?? list.count
    }
    /// The question to show; nil when every question of the phase is answered and passed.
    func currentIndex(_ phase: String) -> Int? {
        let list = questions(phase), index = cursor(phase)
        if index < list.count { return index }
        return list.firstIndex { !answered($0) }
    }
    func finished(_ phase: String) -> Bool { currentIndex(phase) == nil }
    mutating func move(_ phase: String, to index: Int) { cursors[cursorKey(phase)] = max(0, index) }
    /// Keeps the shown question in place while others' updates arrive.
    mutating func pin(_ phase: String) { if let index = currentIndex(phase) { cursors[cursorKey(phase)] = index } }
    mutating func advance(past itemId: String) {
        guard let item = items.first(where: { $0.id == itemId }),
              let index = questions(item.phase).firstIndex(where: { $0.id == itemId }) else { return }
        cursors[cursorKey(item.phase)] = index + 1
    }

    // MARK: The open checklist

    enum Applied: Equatable { case ignored, updated, reset, takenOver(String) }

    mutating func apply(_ next: PBBRecord) -> Applied {
        var result = Applied.updated
        if let old = record, old.id == next.id {
            if next.revision < old.revision { return .ignored }
            let me = context.employee.id
            if old.runToken(role) == next.runToken(role) {
                if old.owner(role) == me, let owner = next.owner(role), owner != me, next.signature(role) == nil {
                    let name = next.takeovers?.last { $0.role == role.rawValue }?.toName ?? "Another employee"
                    record = nil
                    return .takenOver(name)
                }
            } else {
                gate = next.gate
                result = .reset
            }
        }
        record = next
        operation = next.operation
        if operation.isTow { towExpanded = true }
        for phase in ["pre", "after"] { pin(phase) }
        return result
    }

    enum Screen: Equatable {
        case gate
        case completed, spotterDone, driverDone
        case notQualified, otherEmployee
        case questions(phase: String, index: Int)
        case sign, startMovement, moving
    }

    var screen: Screen {
        guard let r = record else { return .gate }
        if r.completedAt != nil { return .completed }
        if role == .spotter, r.signature(.spotter) != nil { return .spotterDone }
        if role == .driver, r.signature(.driver) != nil { return .driverDone }
        if !qualified(role) { return .notQualified }
        if let owner = r.owner(role), owner != context.employee.id { return .otherEmployee }
        if r.movingAt == nil || role == .spotter {
            if let index = currentIndex("pre") { return .questions(phase: "pre", index: index) }
            return role == .spotter ? .sign : .startMovement
        }
        if r.dockedAt == nil { return .moving }
        if let index = currentIndex("after") { return .questions(phase: "after", index: index) }
        return .sign
    }

    /// Progress of the signed-in role, shown until its signature is saved.
    var steps: [Step] {
        guard let r = record else { return [] }
        let checked = finished("pre")
        if role == .spotter { return [Step(label: "Checks", done: checked), Step(label: "Sign", done: false)] }
        return [
            Step(label: "Checks", done: checked || r.movingAt != nil),
            Step(label: "Move", done: r.movingAt != nil && r.dockedAt != nil),
            Step(label: r.kind == "departure" ? "In box" : "Docked", done: r.dockedAt != nil && complete("after")),
            Step(label: "Sign", done: false),
        ]
    }

    /// The employee started this role (first checks done) but has not signed it.
    var needsSignature: Bool {
        guard let r = record else { return false }
        return r.completedAt == nil && r.signature(role) == nil && r.owner(role) == context.employee.id && complete("pre")
    }
}
