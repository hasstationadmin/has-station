import Foundation

/// How a report cell is shown, edited and sent: the same rules as the website's has-report-math.js.
/// The server calculates every formula, so the app only reads its results.
enum ReportCell {
    static func isEmpty(_ value: JSON) -> Bool { value.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    /// What the page shows: a formula's result, a time as HH:MM, hours with two decimals.
    static func shown(_ sheet: JSON, _ address: String) -> String {
        let cell = sheet.cells[address]
        return format(cell.formula.exists ? sheet.calculated[address] : cell.value, cell)
    }
    static func number(_ sheet: JSON, _ address: String) -> Double {
        let cell = sheet.cells[address], value = cell.formula.exists ? sheet.calculated[address] : cell.value
        return (value.raw as? NSNumber)?.doubleValue ?? Double(value.text) ?? 0
    }

    static func format(_ value: JSON, _ cell: JSON) -> String {
        guard let number = (value.raw as? NSNumber)?.doubleValue else { return value.text }
        let style = cell.numFmt.text
        if cell.type.text == "time" || style.range(of: "[hH].*:[mM]", options: .regularExpression) != nil {
            let minutes = ((Int((number * 1440).rounded()) % 1440) + 1440) % 1440
            return String(format: "%02d:%02d", minutes / 60, minutes % 60)
        }
        if style.contains("%") { return String(format: "%.1f%%", number * 100) }
        if style.contains("$") { return String(format: "$%.2f", number) }
        if style.contains(".00") { return String(format: "%.2f", number) }
        return NSNumber(value: (number * 10_000).rounded() / 10_000).stringValue
    }

    /// What the field holds when it is opened.
    static func editing(_ cell: JSON) -> String {
        if cell.formula.exists { return "=" + cell.formula.text }
        return cell.type.text == "time" ? format(cell.value, cell) : cell.value.text
    }

    /// Typed text as the server stores it: numbers as numbers, 1305 and 13:05 as a part of the day.
    static func entered(_ typed: String, _ cell: JSON) -> Any {
        let isTime = cell.type.text == "time", plain = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        guard isTime || cell.formulaAllowed.bool else { return typed }
        if isTime, let time = time(plain) { return time }
        if plain.range(of: "^[+-]?([0-9]+\\.?[0-9]*|\\.[0-9]+)$", options: .regularExpression) != nil, let number = Double(plain) { return number }
        return plain
    }

    private static func time(_ text: String) -> Double? {
        let hour: Int, minute: Int
        if text.range(of: "^[0-9]{1,2}:[0-9]{2}$", options: .regularExpression) != nil {
            let parts = text.split(separator: ":").compactMap { Int($0) }
            (hour, minute) = (parts[0], parts[1])
        } else if let value = Int(text), value > 1 { (hour, minute) = (value / 100, value % 100) } else { return nil }
        return (0...23).contains(hour) && (0...59).contains(minute) ? Double(hour * 60 + minute) / 1440 : nil
    }

    static func hasData(_ sheet: JSON, _ row: Int, _ columns: [String]) -> Bool { columns.contains { !isEmpty(sheet.cells["\($0)\(row)"].value) } }
}

/// "2026-12". Reports start in 2026.
enum ReportMonth {
    static func step(_ month: String, _ by: Int) -> String {
        let parts = month.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 2 else { return month }
        let index = max(2026 * 12, parts[0] * 12 + parts[1] - 1 + by)
        return String(format: "%04d-%02d", index / 12, index % 12 + 1)
    }
    static func days(_ month: String) -> Int {
        let parts = month.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 2 else { return 31 }
        if parts[1] == 2 { return parts[0] % 4 == 0 && (parts[0] % 100 != 0 || parts[0] % 400 == 0) ? 29 : 28 }
        return [4, 6, 9, 11].contains(parts[1]) ? 30 : 31
    }
    static func title(_ month: String) -> String {
        let names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
        let parts = month.split(separator: "-").compactMap { Int($0) }
        return parts.count == 2 && (1...12).contains(parts[1]) ? names[parts[1] - 1] + " \(parts[0])" : month
    }
}

/// One daily charge of Rechargeable hours while it is edited (has-recharge.js).
struct RechargeDraft: Equatable {
    static let categories = ["ST", "T5", "DT", "TRAIN"]
    static let legs = [["B9", "F9", "I9", "B10", "F10", "I10"], ["M9", "P9", "S9", "M10", "P10", "S10"], ["B12", "F12", "I12", "B13", "F13", "I13"], ["M12", "P12", "S12", "M13", "P13", "S13"]]
    static let legLabels = ["Flight No.", "STA", "STD", "Delay code", "ATA", "ATD"]

    /// Never edited here, so it makes no difference between two drafts.
    struct Kept: Equatable {
        let value: JSON
        static func == (_: Kept, _: Kept) -> Bool { true }
    }

    struct Person: Identifiable, Equatable {
        /// The line on the printed form, 23 to 59.
        var id: Int
        var name = ""
        var remark = ""
        /// Typed hours by role × 4 + category.
        var hours: [Int: String] = [:]
        var total: Double { hours.values.compactMap(RechargeDraft.number).reduce(0, +) }
    }

    let id: String
    let month: String
    let roles: [String]
    let fieldNames: [String]
    let lastRow: Int
    /// Bold, colors and alignment set on the website, kept as they are.
    let formats: Kept
    var day: Int
    var monthly: Bool
    var reason: String
    var fields: [String: String]
    var people: [Person]
    /// Per category, one amount for each WWH period.
    var allocations: [[String]]

    init(state: JSON, day: Int, entry: JSON = JSON()) {
        id = entry.id
        month = state.month.text
        roles = state.roles.list.map(\.text)
        fieldNames = state.form.fields.list.map(\.text)
        self.day = entry.day.exists ? entry.day.int : day
        monthly = entry.monthly.bool
        reason = entry.reason.text
        formats = Kept(value: entry.formats)
        let used = entry.lines.list + entry.rows.list
        lastRow = state.scope.station.text == "LAX" && state.scope.account.text == "SQ" && !used.contains { $0.row.int == 59 } ? 58 : 59
        var values: [String: String] = [:]
        for source in [state.scheduledTimes, entry.fields, state.dayScheduledTimes["\(self.day)"]] {
            for (key, value) in source.raw as? [String: Any] ?? [:] { values[key] = JSON(value).text }
        }
        values["B9"] = JSON.first(entry.fields.B9, entry.flight, state.dayFlights["\(self.day)"])
        fields = values

        var rows: [Int: Person] = [:]
        // Older charges repeated the reason in every row's remark.
        func remark(_ text: String) -> String {
            func compact(_ text: String) -> String { text.components(separatedBy: .newlines).joined().trimmingCharacters(in: .whitespaces) }
            return !entry.rowRemarksIndependent.bool && compact(text) == compact(entry.reason.text) ? "" : text
        }
        for row in entry.rows.list { rows[row.row.int] = Person(id: row.row.int, name: row.name.text, remark: remark(row.reason.text)) }
        for (index, line) in entry.lines.list.enumerated() {
            let number = line.row.exists ? line.row.int : 23 + index
            var person = rows[number] ?? Person(id: number)
            person.name = line.name.text
            if !line.reason.text.isEmpty { person.remark = remark(line.reason.text) }
            if let role = roles.firstIndex(of: line.role.text), let category = Self.categories.firstIndex(of: line.category.text) { person.hours[role * 4 + category] = line.hours.text }
            rows[number] = person
        }
        people = rows.values.sorted { $0.id < $1.id }
        let periods = state.periods.list.count
        allocations = Self.categories.map { name in
            let saved = entry.allocations[name].list.map(\.text)
            return (0..<periods).map { saved.indices.contains($0) ? saved[$0] : "0" }
        }
    }

    static func number(_ text: String) -> Double? {
        let plain = text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
        return plain.isEmpty ? 0 : Double(plain)
    }
    private static func hours(_ text: String) throws -> Double {
        guard let value = number(text), value.isFinite, value >= 0, value <= 10_000, abs(value * 100 - (value * 100).rounded()) < 1e-7 else {
            throw APIError(message: "Hours must be non-negative numbers with up to two decimals.")
        }
        return value
    }

    func charged(_ category: Int) -> Double { people.reduce(0) { sum, person in sum + person.hours.filter { $0.key % 4 == category }.values.compactMap(Self.number).reduce(0, +) } }
    func allocated(_ category: Int) -> Double { allocations[category].compactMap(Self.number).reduce(0, +) }
    var total: Double { people.reduce(0) { $0 + $1.total } }

    mutating func addPerson() -> Int? {
        guard let free = (23...lastRow).first(where: { row in !people.contains { $0.id == row } }) else { return nil }
        people.append(Person(id: free))
        people.sort { $0.id < $1.id }
        return free
    }

    func body() throws -> [String: Any] {
        var lines: [[String: Any]] = []
        for person in people {
            for index in person.hours.keys.sorted() {
                let value = try Self.hours(person.hours[index] ?? "")
                if value > 0 { lines.append(["row": person.id, "name": person.name, "role": roles[index / 4], "category": Self.categories[index % 4], "hours": value, "reason": person.remark]) }
            }
        }
        let amounts = try allocations.map { try $0.map(Self.hours) }
        let body: [String: Any] = [
            "day": monthly ? ReportMonth.days(month) : day, "monthly": monthly, "reason": reason, "lines": lines,
            "flight": ["B9", "M9", "B12", "M12"].compactMap { fields[$0] }.filter { !$0.isEmpty }.joined(separator: "/"),
            "fields": Dictionary(uniqueKeysWithValues: fieldNames.map { ($0, fields[$0] ?? "") }),
            "rows": people.filter { !$0.name.isEmpty || !$0.remark.isEmpty }.map { ["row": $0.id, "name": $0.name, "reason": $0.remark] as [String: Any] },
            "allocations": Dictionary(uniqueKeysWithValues: zip(Self.categories, amounts))
        ]
        return formats.value.exists ? body.merging(["formats": formats.value.raw ?? [String: Any]()]) { $1 } : body
    }
}

/// How a Word form's fields are laid out, and which boxes exclude each other (has-word-reports.js).
enum WordForm {
    struct Part: Identifiable { var title: String; var fields: [JSON]; var id: String { title } }

    static func choice(_ key: String) -> String? {
        for prefix in ["status", "rehire", "purpose"] where key.hasPrefix(prefix + "_") { return prefix }
        return key.range(of: "^check_15_[0-9]+_[02]$", options: .regularExpression) != nil ? "separation" : nil
    }

    static func parts(_ form: JSON) -> [Part] {
        var parts: [Part] = []
        for field in form.fields.list {
            let name = title(form.kind.text, field)
            if let index = parts.firstIndex(where: { $0.title == name }) { parts[index].fields.append(field) } else { parts.append(Part(title: name, fields: [field])) }
        }
        return parts
    }

    private static func title(_ kind: String, _ field: JSON) -> String {
        let key = field.key.text
        func starts(_ prefix: String) -> Bool { key.hasPrefix(prefix) }
        switch kind {
        case "cos":
            if starts("status_") { return "Type" }
            if starts("check_9_2") { return "Classification" }
            if starts("check_9_") { return "Change type — check all that apply" }
            if starts("check_15_") {
                return key.hasSuffix("_0") ? "Voluntary resignation — attach the letter" : key.hasSuffix("_2") ? "Involuntary termination — attach performance notices" : "Leave of absence — attach supporting documents"
            }
            if starts("rehire_") || key == "last_day" { return "Separation" }
            if key == "start" || key == "end" { return "Leave dates" }
            if ["from", "to", "explanation"].contains(key) { return "Change" }
            if starts("manager") || starts("admin") { return "Signatures" }
            return "Employee"
        case "paf":
            if starts("check_7_") { return "Reason" }
            if starts("check_9_") || starts("check_11_") { return "Action — check all that apply" }
            if starts("check_31_") || key == "follow_date" { return "Follow up required?" }
            return field.type.text == "textarea" ? field.label.text : "Employee"
        case "discussion":
            if starts("purpose_") || key == "other" { return "Purpose of discussion" }
            return field.type.text == "textarea" ? field.label.text : "Employee"
        default: return field.type.text == "textarea" ? field.label.text : "Incident"
        }
    }

    /// The numbered handbook rules in paf-company-policies.js.
    static func policies(_ source: Data) -> JSON {
        guard let text = String(data: source, encoding: .utf8), let start = text.range(of: "=>({"), let end = text.range(of: "}))", options: .backwards), start.lowerBound < end.lowerBound else { return JSON() }
        let object = text[text.index(before: start.upperBound)...end.lowerBound]
        return JSON(try? JSONSerialization.jsonObject(with: Data(object.utf8)))
    }
}
