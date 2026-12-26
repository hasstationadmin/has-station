import SwiftUI
import Charts

/// A year of worked, budgeted and recharged hours, and flight delays (has-report-dashboard.js).
struct ReportStatisticsView: View {
    @EnvironmentObject private var session: Session
    @State private var year = Int(ReportStore.thisMonth.prefix(4)) ?? 2026
    @State private var reply: JSON?
    @State private var problem = ""
    @State private var delays = "arrival"

    private static let names = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
    private static let short: [String] = names.map { String($0.prefix(1)) }

    private func number(_ value: JSON) -> Double? { (value.raw as? NSNumber)?.doubleValue }
    private func comparable(_ row: JSON) -> Bool { ["surplus", "overrun", "balanced"].contains(row.state.text) }
    private func past(_ row: JSON) -> Bool { row.month.text <= ReportStore.thisMonth }
    private func index(_ row: JSON) -> Int { (Int(row.month.text.suffix(2)) ?? 1) - 1 }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 16) {
                HStack {
                    Button { year -= 1 } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }.disabled(year <= 2026).accessibilityLabel("Previous year")
                    Spacer()
                    Text(String(year)).font(.headline).foregroundColor(.navy)
                    Spacer()
                    Button { year += 1 } label: { Image(systemName: "chevron.right").frame(width: 44, height: 44) }.accessibilityLabel("Next year")
                }
                .card(6)
                if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
                if let reply {
                    let months = reply.months.list
                    summary(months)
                    budget(months)
                    balance(months)
                    recharge(months)
                    delay(months)
                    details(months)
                } else if problem.isEmpty { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
            }
            .padding(16)
        }
        .background(PageBackground())
        .navigationTitle("Hours statistics").navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: "\(year)|\(session.workspace?.label ?? "")") { await load() }
    }

    private func load() async {
        if reply?.year.int != year { reply = nil }
        do { reply = try await API.shared.load("/has-report-api/dashboard/\(year)"); problem = "" } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func hours(_ value: Double?) -> String { value.map { String(format: "%.2f", $0) } ?? "—" }

    private func summary(_ months: [JSON]) -> some View {
        let settled = months.filter { comparable($0) && past($0) }, saved = months.filter { $0.hasWWH.bool && past($0) }
        func sum(_ rows: [JSON], _ key: String) -> Double? { let values = rows.compactMap { number($0[key]) }; return values.isEmpty ? nil : values.reduce(0, +) }
        func late(_ kind: String) -> String { let rows = months.filter { past($0) && $0.flightDelays[kind].evaluated.int > 0 }; return rows.isEmpty ? "—" : "\(rows.reduce(0) { $0 + $1.flightDelays[kind].total.int })" }
        let rows: [(String, String)] = [("Budget hours", hours(sum(settled, "budgetHours"))), ("Actual hours", hours(sum(settled, "actualHours"))), ("Recharge hours", hours(sum(saved, "rechargeHours"))),
                                        ("Hours balance", hours(sum(settled, "balanceHours"))), ("Arrival delays", late("arrival")), ("Departure delays", late("departure"))]
        return VStack(alignment: .leading, spacing: 12) {
            Facts(rows: rows)
            Text("\(settled.count) month\(settled.count == 1 ? "" : "s") with both DA and WWH. The current month is provisional.").font(.footnote).foregroundColor(.muted)
        }
        .card()
    }

    private func panel<Content: View>(_ title: String, _ text: String = "", @ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).font(.headline).foregroundColor(.navy)
            if !text.isEmpty { Text(text).font(.footnote).foregroundColor(.muted) }
            content().chartXScale(domain: -1...12).chartXAxis { AxisMarks(values: Array(0...11)) { mark in AxisValueLabel(anchor: .top) { if let index = mark.as(Int.self), Self.short.indices.contains(index) { Text(Self.short[index]) } } } }.frame(height: 200)
        }
        .card()
    }

    private func budget(_ months: [JSON]) -> some View {
        let rows = months.filter(comparable)
        return panel("Net actual hours and budget", "Bars are actual minus recharge; the line is the budget. Red is over budget.") {
            Chart {
                ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                    BarMark(x: .value("Month", index(row)), y: .value("Net actual", number(row.netActualHours) ?? 0), width: 14).foregroundStyle((number(row.netActualHours) ?? 0) > (number(row.budgetHours) ?? 0) + 0.005 ? Color.bad : Color.good)
                }
                ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                    LineMark(x: .value("Month", index(row)), y: .value("Budget", number(row.budgetHours) ?? 0)).foregroundStyle(Color.brand).symbol(.circle)
                }
            }
        }
    }

    private func balance(_ months: [JSON]) -> some View {
        panel("Under or over budget", "Budget + recharge − actual") {
            Chart(Array(months.filter(comparable).enumerated()), id: \.offset) { _, row in
                BarMark(x: .value("Month", index(row)), y: .value("Hours", number(row.balanceHours) ?? 0), width: 14).foregroundStyle((number(row.balanceHours) ?? 0) < 0 ? Color.bad : Color.good)
            }
        }
    }

    private func recharge(_ months: [JSON]) -> some View {
        panel("Recharge hours", "OT ×1.5 and DT ×2") {
            Chart(Array(months.filter { number($0.rechargeHours) != nil }.enumerated()), id: \.offset) { _, row in BarMark(x: .value("Month", index(row)), y: .value("Hours", number(row.rechargeHours) ?? 0), width: 14).foregroundStyle(Color.brand) }
        }
    }

    private func delay(_ months: [JSON]) -> some View {
        let bands: [(key: String, label: String, color: Color)] = [("under30", "1–29 min", .brand), ("from30to59", "30–59 min", Color(hex: 0xF5A524)), ("atLeast60", "60+ min", .bad)]
        var points: [(month: Int, band: String, count: Int)] = []
        for row in months where row.flightDelays[delays].evaluated.int > 0 {
            for band in bands { points.append((month: index(row), band: band.label, count: row.flightDelays[delays][band.key].int)) }
        }
        return VStack(spacing: 10) {
            Picker("Delays", selection: $delays) { Text("Arrival").tag("arrival"); Text("Departure").tag("departure") }.pickerStyle(.segmented)
            panel("Flight delays") {
                Chart(Array(points.enumerated()), id: \.offset) { _, point in
                    BarMark(x: .value("Month", point.month), y: .value("Flights", point.count), width: 14).foregroundStyle(by: .value("Delay", point.band))
                }
                .chartForegroundStyleScale(domain: bands.map(\.label), range: bands.map(\.color))
            }
        }
    }

    private func status(_ row: JSON) -> String {
        switch row.state.text {
        case "not-started": return "Not started"
        case "calculation-error": return "Check formulas"
        default:
            if !row.hasWWH.bool { return "WWH missing" }
            if !row.hasDA.bool { return "DA missing" }
            if !past(row) { return "Future report" }
            return (["surplus": "Under", "overrun": "Over", "balanced": "Balanced"][row.state.text] ?? "Incomplete") + (row.month.text == ReportStore.thisMonth ? " · month to date" : "")
        }
    }

    private func facts(_ row: JSON) -> [(String, String)] {
        let arrival = row.flightDelays.arrival, departure = row.flightDelays.departure
        var rows: [(String, String)] = [("Budget", hours(number(row.budgetHours))), ("Actual", hours(number(row.actualHours))), ("Recharge", hours(number(row.rechargeHours))), ("Balance", hours(number(row.balanceHours)))]
        rows += [("Flights", row.flights.text), ("PAX", row.pax.text)]
        rows += [("Arrival delays", arrival.evaluated.int > 0 ? arrival.total.text : ""), ("Departure delays", departure.evaluated.int > 0 ? departure.total.text : "")]
        return rows
    }

    private func details(_ months: [JSON]) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Monthly details").font(.headline).foregroundColor(.navy)
            ForEach(Array(months.enumerated()), id: \.offset) { _, row in
                DisclosureGroup {
                    Facts(rows: facts(row)).padding(.top, 8)
                } label: { HStack { Text(Self.names[index(row)]).bold(); Spacer(); Text(status(row)).font(.footnote).foregroundColor(.muted) }.foregroundColor(.navy) }
            }
        }
        .card()
    }
}
