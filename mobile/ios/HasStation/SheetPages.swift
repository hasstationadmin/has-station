import SwiftUI

struct SheetColumn: Identifiable {
    var id: String
    var label: String
    var width: CGFloat
    init(_ id: String, _ label: String, _ width: CGFloat) { (self.id, self.label, self.width) = (id, label, width) }
    /// Its place in the sheet: A is 1, AA is 27.
    var number: Int { id.unicodeScalars.reduce(0) { $0 * 26 + Int($1.value) - 64 } }
}

/// A day of the DA, by the name the page scrolls to.
private struct SheetDay: Identifiable {
    var day: JSON
    var id: String { "day\(day.day.int)" }
}

// MARK: - DA

/// Daily Flight Activity as on the website's phone page: a card per day with the day's table.
struct DailyActivityView: View {
    var parts: [String]
    @StateObject private var store: ReportStore
    @StateObject private var editor: SheetEditor
    /// Days a person opened or closed; the others follow the date.
    @State private var opened: [String: Bool] = [:]
    /// Empty rows a person asked for, by day.
    @State private var added: [String: Int] = [:]
    @State private var removing: JSON?

    init(parts: [String]) {
        self.parts = parts
        let store = ReportStore(kind: "da", part: parts.first)
        _store = StateObject(wrappedValue: store)
        _editor = StateObject(wrappedValue: SheetEditor(store: store))
    }

    private static let columns: [SheetColumn] = [
        SheetColumn("C", "FLT#", 88), SheetColumn("D", "A/C Type", 92), SheetColumn("E", "STA", 86), SheetColumn("F", "ATA", 86), SheetColumn("G", "STD", 86), SheetColumn("H", "ATD", 86), SheetColumn("I", "Airborne", 86), SheetColumn("J", "Delay / Reason", 240),
        SheetColumn("K", "PAX", 86), SheetColumn("L", "# Flights", 86), SheetColumn("M", "HAS Delay", 86), SheetColumn("N", "Flight CT/WK", 86), SheetColumn("O", "W/C Arrival", 86), SheetColumn("P", "W/C Departure", 86)
    ]
    /// One value for the whole day or week: shown once, in its first row.
    private static let merged = ["L", "M", "N"]
    private static let entries = ["C", "D", "E", "F", "G", "H", "I", "J", "K", "O", "P"]

    var body: some View {
        SheetPage(store: store, editor: editor, title: "Daily Flight Activity", parts: parts) { sheet in
            let missing = Set(sheet.completion.rows.list.flatMap { $0.missing.list.map(\.address.text) })
            let hidden = Set(sheet.hiddenColumns.list.map(\.int))
            let columns = Self.columns.filter { column in store.cells["\(column.id)6"] != nil && !hidden.contains(column.number) || Self.merged.contains(column.id) }
            ForEach(sheet.days.list.map(SheetDay.init)) { card(sheet, $0.day, columns, missing) }
        } actions: { EmptyView() }
        .onAppear {
            editor.order = { order() }
            editor.naming = { name($0) }
        }
        .confirmationDialog("Remove the last added row and its contents?", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }), titleVisibility: .visible, presenting: removing) { day in
            Button("Remove", role: .destructive) { Task { await rows(day, -1, confirmed: true) } }
        }
    }

    private func key(_ day: JSON) -> String { store.key + "|\(day.day.int)" }
    private func isOpen(_ day: JSON) -> Bool { opened[key(day)] ?? (store.month + String(format: "-%02d", day.day.int) <= AccountStatistics.today) }
    private func lines(_ day: JSON) -> [Int] { Array(day.start.int...max(day.start.int, day.end.int)) }

    /// Rows with something in them, the first one, and the ones a person added.
    private func shown(_ sheet: JSON, _ day: JSON) -> [Int] {
        let all = lines(day), extra = sheet.extraRows["\(day.day.int)"].int
        let typing = editor.active.flatMap { Int($0.drop { $0.isLetter }) }
        var rows = all.filter { row in
            if row == day.start.int || row == typing { return true }
            if row >= day.end.int - extra, row < day.end.int { return true }
            return Self.entries.contains { store.filled("\($0)\(row)") }
        }
        rows += all.filter { !rows.contains($0) }.prefix(added[key(day)] ?? 0)
        return rows.sorted()
    }

    /// Where a day's or week's one value is kept: the row itself or the nearest one above.
    private func top(_ column: String, _ row: Int) -> String? {
        for above in stride(from: row, through: 6, by: -1) where store.cells["\(column)\(above)"] != nil { return "\(column)\(above)" }
        return nil
    }

    private func card(_ sheet: JSON, _ day: JSON, _ columns: [SheetColumn], _ missing: Set<String>) -> some View {
        let all = lines(day), pax = Int(all.map { store.number("K\($0)") }.reduce(0, +)), flights = Int(all.map { store.number("L\($0)") }.reduce(0, +))
        let title = "\(day.day.int) " + sheet.cells["B\(day.start.int)"].value.text.trimmingCharacters(in: .whitespaces)
        return SheetCard(title: title, detail: "PAX: \(pax.formatted()) · Flights: \(flights)", open: Binding(get: { isOpen(day) }, set: { opened[key(day)] = $0 })) {
            VStack(spacing: 0) {
                ScrollView(.horizontal, showsIndicators: true) {
                    VStack(alignment: .leading, spacing: 0) {
                        HStack(spacing: 0) { ForEach(columns) { SheetHeading(text: $0.label, width: $0.width) } }.fixedSize(horizontal: false, vertical: true)
                        ForEach(shown(sheet, day), id: \.self) { row in
                            HStack(spacing: 0) { ForEach(columns) { column in box(day, column, row, missing) } }.fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
                HStack(spacing: 8) {
                    Button("+ row") { Task { await add(sheet, day) } }.accessibilityLabel("Add a row to day \(day.day.int)")
                    Button("− row") { remove(sheet, day) }.disabled((added[key(day)] ?? 0) == 0 && sheet.extraRows["\(day.day.int)"].int == 0).accessibilityLabel("Remove a row from day \(day.day.int)")
                    Spacer()
                }
                .font(.footnote.weight(.semibold)).buttonStyle(.bordered).tint(Color(hex: 0x2572CE))
                .padding(.horizontal, 10).padding(.vertical, 7).background(Color(hex: 0xF8FBFF))
            }
        }
    }

    @ViewBuilder private func box(_ day: JSON, _ column: SheetColumn, _ row: Int, _ missing: Set<String>) -> some View {
        let address = "\(column.id)\(row)"
        if !Self.merged.contains(column.id) {
            SheetCell(store: store, editor: editor, address: address, width: column.width, missing: missing.contains(address) && !store.filled(address), alignment: column.id == "J" ? .leading : .center, lines: column.id == "J" ? 6 : 2)
        } else if row == day.start.int, let owner = top(column.id, row), owner == address || column.id == "N" {
            // The week's count belongs to several days, so only the day that holds the cell can be scrolled to by it.
            if owner == address { SheetCell(store: store, editor: editor, address: owner, width: column.width) } else { filler(column.width, store.shown(owner)) }
        } else { filler(column.width, "") }
    }

    private func filler(_ width: CGFloat, _ text: String) -> some View {
        Text(text).font(.system(size: 14)).foregroundColor(Color(hex: 0x1D385B)).frame(width: width).frame(maxHeight: .infinity).background(Color(hex: 0xF7FAFE))
            .overlay(alignment: .trailing) { Rectangle().fill(Color(hex: 0xE3EAF5)).frame(width: 1) }
    }

    private func order() -> [String] {
        guard let sheet = store.sheet else { return [] }
        return sheet.days.list.filter(isOpen).flatMap { day in shown(sheet, day).flatMap { row in Self.columns.map { "\($0.id)\(row)" } } }.filter { store.cells[$0]?.editable.bool == true }
    }

    private func name(_ address: String) -> String {
        let row = Int(address.drop { $0.isLetter }) ?? 0, column = String(address.prefix { $0.isLetter })
        let day = store.sheet?.days.list.first { ($0.start.int...max($0.start.int, $0.end.int)).contains(row) }
        let flight = Self.merged.contains(column) || column == "C" ? "" : store.shown("C\(row)")
        return ["Day \(day?.day.int ?? 0)", flight, Self.columns.first { $0.id == column }?.label ?? column].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    private func add(_ sheet: JSON, _ day: JSON) async {
        if shown(sheet, day).count < lines(day).count { added[key(day), default: 0] += 1 } else { await rows(day, 1) }
    }

    private func remove(_ sheet: JSON, _ day: JSON) {
        if let count = added[key(day)], count > 0 { added[key(day)] = count - 1; return }
        guard editor.commit() else { return }
        editor.leave()
        removing = day
    }

    private func rows(_ day: JSON, _ delta: Int, confirmed: Bool = false) async {
        guard editor.commit() else { return }
        do { try await store.changeRows(delta, day: day.day.int, confirmed: confirmed) } catch { store.problem = error.localizedDescription }
    }
}

// MARK: - WWH

/// Weekly Worked Hours as on the website's phone page: one table to move sideways, and the comments below.
struct WorkedHoursView: View {
    @StateObject private var store: ReportStore
    @StateObject private var editor: SheetEditor
    @State private var reading = false
    @State private var comments = false
    @State private var training = false

    init() {
        let store = ReportStore(kind: "wwh")
        _store = StateObject(wrappedValue: store)
        _editor = StateObject(wrappedValue: SheetEditor(store: store))
    }

    private static let columns: [SheetColumn] = [
        SheetColumn("B", "Week Ending Date", 100), SheetColumn("D", "Contract Hrs (wk)", 88), SheetColumn("E", "Actual Hrs", 88), SheetColumn("C", "Contract Hrs Daily", 92), SheetColumn("F", "Actual REG", 92), SheetColumn("G", "Actual OT", 92), SheetColumn("H", "Actual DT", 92), SheetColumn("I", "Training", 92),
        SheetColumn("J", "Rebill Total", 92), SheetColumn("K", "Rebill REG", 92), SheetColumn("L", "Rebill OT", 92), SheetColumn("M", "Rebill DT", 92), SheetColumn("N", "Rebill Training", 92), SheetColumn("O", "Total Over / Under", 92),
        SheetColumn("T", "Hallmark Delays", 92), SheetColumn("U", "Delay Hours", 92), SheetColumn("V", "Rebill Delays", 92), SheetColumn("W", "Non-Rebill CNXL", 92), SheetColumn("X", "Rebill CNXL", 92), SheetColumn("Y", "Planned Flights", 92), SheetColumn("Z", "Actual Flights", 92), SheetColumn("AA", "PAX", 92)
    ]
    private static let row: CGFloat = 46
    private static let top: CGFloat = 52

    var body: some View {
        SheetPage(store: store, editor: editor, title: "Weekly Worked Hours") { sheet in
            let hidden = Set(sheet.hiddenColumns.list.map(\.int))
            let columns = Self.columns.filter { !hidden.contains($0.number) }
            table(columns)
            SheetCard(title: "Comments", open: $comments) { notes(13) }
            SheetCard(title: "Training Comments", open: $training) { notes(20) }
        } actions: { Button { reading = true } label: { Label("Instructions", systemImage: "questionmark.circle") } }
        .onAppear {
            editor.order = { ((5...11).flatMap { row in Self.columns.map { "\($0.id)\(row)" } } + (comments ? (13...18).map { "B\($0)" } : []) + (training ? (20...25).map { "B\($0)" } : [])).filter { store.cells[$0]?.editable.bool == true } }
            editor.naming = { name($0) }
        }
        .sheet(isPresented: $reading) { NavigationStack { InstructionsView() } }
    }

    /// The week stays in view while the numbers move sideways.
    private func table(_ columns: [SheetColumn]) -> some View {
        HStack(spacing: 0) {
            VStack(spacing: 0) {
                SheetHeading(text: "Week", width: 54).frame(height: Self.top)
                ForEach(5...11, id: \.self) { row in
                    Text(row == 11 ? "Total" : "\(row - 4)").font(.system(size: 14, weight: .semibold)).foregroundColor(.navy).frame(width: 54, height: Self.row).background(Color(hex: 0xF7FAFE))
                        .overlay(alignment: .bottom) { Rectangle().fill(Color(hex: 0xE3EAF5)).frame(height: 1) }
                }
            }
            .overlay(alignment: .trailing) { Rectangle().fill(Color(hex: 0xC6D6EC)).frame(width: 1) }
            ScrollView(.horizontal, showsIndicators: true) {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 0) { ForEach(columns) { SheetHeading(text: $0.label, width: $0.width) } }.frame(height: Self.top)
                    ForEach(5...11, id: \.self) { row in
                        HStack(spacing: 0) { ForEach(columns) { SheetCell(store: store, editor: editor, address: "\($0.id)\(row)", width: $0.width, lines: 2) } }.frame(height: Self.row)
                    }
                }
            }
        }
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 13, style: .continuous).strokeBorder(Color(hex: 0xD1DFF3), lineWidth: 1))
    }

    private func notes(_ first: Int) -> some View {
        VStack(spacing: 0) {
            ForEach(first..<first + 6, id: \.self) { row in
                HStack(spacing: 0) {
                    Text("Week \(row - first + 1)").font(.footnote.weight(.semibold)).foregroundColor(.muted).frame(width: 70)
                    GeometryReader { area in SheetCell(store: store, editor: editor, address: "B\(row)", width: area.size.width, alignment: .leading, lines: nil) }
                        .frame(minHeight: height("B\(row)"))
                }
                .overlay(alignment: .bottom) { Rectangle().fill(Color(hex: 0xE3EAF5)).frame(height: 1) }
            }
        }
    }

    /// Room for a comment of several lines, about 34 letters each on the smallest iPhone.
    private func height(_ address: String) -> CGFloat {
        let text = editor.active == address ? editor.text : store.shown(address)
        let lines = text.components(separatedBy: "\n").reduce(0) { $0 + max(1, ($1.count + 33) / 34) }
        return max(46, CGFloat(lines) * 18 + 16)
    }

    private func name(_ address: String) -> String {
        let row = Int(address.drop { $0.isLetter }) ?? 0, column = String(address.prefix { $0.isLetter })
        if (13...18).contains(row) { return "Week \(row - 12) · Comments" }
        if (20...25).contains(row) { return "Week \(row - 19) · Training Comments" }
        return (row == 11 ? "Total" : "Week \(row - 4)") + " · " + (Self.columns.first { $0.id == column }?.label ?? column)
    }
}
