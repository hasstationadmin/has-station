import SwiftUI

/// One account's coverage day by day, arrivals and departures on separate tabs (the website's two monthly calendars).
struct CoverageCalendar: View {
    var reply: JSON
    var today: String
    var period: Period
    /// The small version for Home: the month's totals and its days on one card. The arrows change this month.
    var month: Binding<String>?
    var pick: (String) -> Void
    @State private var type = "arrival"

    private struct Day {
        var expected = 0, covered = 0, spotter = 0, driver = 0, untimely = 0
        var inProgress = false
        /// Today counts only the flights already started.
        var due: Int { inProgress ? min(expected, covered + spotter + driver) : expected }
        var label: String {
            guard expected > 0 else { return "no scheduled flights" }
            var parts = ["\(covered) of \(expected) flights completed"]
            if inProgress { parts.insert("in progress", at: 0) }
            if untimely > 0 { parts.append("\(untimely) untimely") }
            if spotter > 0 { parts.append("\(spotter) Spotter only") }
            if driver > 0 { parts.append("\(driver) Driver only") }
            return parts.joined(separator: ", ")
        }
    }

    private var compact: Bool { month != nil }

    @ViewBuilder var body: some View {
        if let month { small(month) } else { full }
    }

    private func small(_ month: Binding<String>) -> some View {
        let arrivals = days("arrival"), departures = days("departure")
        return VStack(spacing: 8) {
            totals(Array(arrivals.values) + Array(departures.values), month)
            HStack(spacing: 0) {
                ForEach(["arrival", "departure"], id: \.self) { option in
                    let all = (option == "arrival" ? arrivals : departures).values
                    tab(option, note: "\(all.reduce(0) { $0 + $1.covered })/\(all.reduce(0) { $0 + $1.due })")
                }
            }
            .padding(2).background(Crystal(look: .track, radius: 20))
            grid(month.wrappedValue, type == "arrival" ? arrivals : departures, DayFlights(data: reply))
        }
        .card(12)
    }

    private func totals(_ days: [Day], _ month: Binding<String>) -> some View {
        let total = Coverage(expected: days.reduce(0) { $0 + $1.due }, covered: days.reduce(0) { $0 + $1.covered }, spotter: days.reduce(0) { $0 + $1.spotter },
                             driver: days.reduce(0) { $0 + $1.driver }, untimely: days.reduce(0) { $0 + $1.untimely })
        return HStack(spacing: 12) {
            // Drawn anew when other numbers arrive, so it fills up again.
            Ring(value: total, size: 84).id("\(month.wrappedValue)|\(total.expected)|\(total.covered)")
            VStack(spacing: 4) {
                HStack(spacing: 0) {
                    Button { month.wrappedValue = ReportMonth.step(month.wrappedValue, -1) } label: { Image(systemName: "chevron.left").frame(width: 40, height: 36).contentShape(Rectangle()) }.accessibilityLabel("Previous month")
                    Text(ReportMonth.title(month.wrappedValue)).font(.subheadline.bold()).foregroundColor(.navy).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: .infinity)
                    Button { month.wrappedValue = ReportMonth.step(month.wrappedValue, 1) } label: { Image(systemName: "chevron.right").frame(width: 40, height: 36).contentShape(Rectangle()) }
                        .disabled(month.wrappedValue >= String(today.prefix(7))).accessibilityLabel("Next month")
                }
                .buttonStyle(.borderless)
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible())], spacing: 6) {
                    count("Completed", total.covered, 0x258BE8)
                    count("Untimely", total.untimely, 0xE5484D)
                    count("Spotter only", total.spotter, 0xF7B23B)
                    count("Driver only", total.driver, 0x2FB67C)
                }
            }
        }
    }

    private func count(_ name: String, _ number: Int, _ color: UInt32) -> some View {
        HStack(spacing: 5) {
            Circle().fill(Color(hex: color)).frame(width: 9, height: 9)
            Text(name).lineLimit(1).minimumScaleFactor(0.75)
            Spacer(minLength: 0)
            Text("\(number)").bold().monospacedDigit()
        }
        .font(.caption).foregroundColor(.navy).accessibilityElement(children: .combine)
    }

    private var full: some View {
        let days = self.days(type), flights = DayFlights(data: reply)
        return VStack(alignment: .leading, spacing: 16) {
            tabs
            rates(days)
            ForEach(period.months, id: \.self) { month in
                if period.months.count > 1 { Text(ReportMonth.title(month)).font(.subheadline.bold()).foregroundColor(.navy) }
                grid(month, days, flights)
            }
            legend
            if reply.canMarkFlights.bool { Text("Tap a day to cancel or add a flight or change its aircraft.").font(.footnote).foregroundColor(.muted) }
        }
        .card(14)
    }

    private var tabs: some View {
        HStack(spacing: 0) {
            ForEach(["arrival", "departure"], id: \.self) { option in
                tab(option)
            }
        }
        .padding(2).background(Crystal(look: .track, radius: 23))
    }

    private func tab(_ option: String, note: String = "") -> some View {
        Button { withAnimation(.easeOut(duration: 0.2)) { type = option } } label: {
            HStack(spacing: 6) {
                Label(option.capitalized, systemImage: "airplane." + option)
                if !note.isEmpty { Text(note).font(.caption.bold()).monospacedDigit() }
            }
            .font(.subheadline.weight(.semibold)).foregroundColor(type == option ? .navy : .muted).lineLimit(1).minimumScaleFactor(0.7)
            .frame(maxWidth: .infinity, minHeight: compact ? 36 : 44).contentShape(Rectangle())
            .background { if type == option { Crystal(look: .segment, radius: compact ? 18 : 21) } }
        }
        .buttonStyle(.plain).accessibilityAddTraits(type == option ? .isSelected : [])
    }

    private func rates(_ days: [String: Day]) -> some View {
        let due = days.values.reduce(0) { $0 + $1.due }, done = days.values.reduce(0) { $0 + $1.covered }
        let rate = due > 0 ? (Double(done) / Double(due) * 1000).rounded() / 10 : nil
        return HStack(spacing: 10) {
            tile("Completion rate", rate, "\(done) / \(due) flights", Color(hex: 0x258BE8))
            tile("Incomplete rate", rate.map { 100 - $0 }, "\(max(0, due - done)) / \(due) flights", .navy)
        }
        .id(type)
    }

    private func tile(_ title: String, _ rate: Double?, _ note: String, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.caption.weight(.semibold)).foregroundColor(.muted)
            Charging { progress in Text(rate.map { String(format: "%.1f%%", $0 * progress) } ?? "—").font(.title3.bold()).monospacedDigit().foregroundColor(color) }
            Text(note).font(.caption).foregroundColor(.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading).padding(12)
        .background(color.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
        .accessibilityElement(children: .combine)
    }

    // MARK: Days

    private func grid(_ month: String, _ days: [String: Day], _ flights: DayFlights) -> some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: compact ? 3 : 4), count: 7), spacing: compact ? 3 : 4) {
            // The operating week starts on Friday, as in the reports.
            ForEach(["Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu"], id: \.self) { Text($0).font(.caption2.bold()).foregroundColor(.muted) }
            ForEach(0..<((DayFlights.weekday(month + "-01") + 2) % 7), id: \.self) { index in Color.clear.frame(height: 1).id("blank\(index)") }
            ForEach(1...ReportMonth.days(month), id: \.self) { number in cell(month + "-" + String(format: "%02d", number), number, days, flights) }
        }
    }

    private func cell(_ date: String, _ number: Int, _ days: [String: Day], _ flights: DayFlights) -> some View {
        let outside = date < period.start || date > period.end, day = days[date], shown = (day?.expected ?? 0) > 0
        let planned = flights.flights(date, type), off = planned.filter { flights.off(date, $0) != nil }
        let added = planned.filter { $0.extra && flights.off(date, $0) == nil }
        let change = [off.isEmpty ? "" : "−\(off.count)", added.isEmpty ? "" : "+\(added.count)"].filter { !$0.isEmpty }.joined(separator: " ")
        return Button { pick(date) } label: {
            if compact {
                smallCell(date, number, day, shown, changed: !change.isEmpty)
            } else {
                VStack(spacing: 3) {
                    HStack(spacing: 2) {
                        Text("\(number)").font(.caption.weight(shown ? .bold : .regular)).foregroundColor(shown ? .navy : .muted)
                        Spacer(minLength: 0)
                        if !change.isEmpty { Text(change).font(.system(size: 9, weight: .bold)).foregroundColor(.amber).lineLimit(1).minimumScaleFactor(0.7) }
                    }
                    .padding(.horizontal, 5)
                    if let day, shown { DayRing(expected: day.expected, covered: day.covered, spotter: day.spotter, driver: day.driver, untimely: day.untimely, inProgress: day.inProgress).id(type + date) }
                    Spacer(minLength: 0)
                }
                .padding(.top, 5).padding(.bottom, 3)
                .frame(maxWidth: .infinity, minHeight: 64)
                .background(Color.brand.opacity(0.05), in: RoundedRectangle(cornerRadius: 9))
                .overlay { if date == today { RoundedRectangle(cornerRadius: 9).stroke(Color.brand, lineWidth: 1.5) } }
            }
        }
        .buttonStyle(.plain)
        .disabled(outside).opacity(outside ? 0.5 : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Day \(number), " + (day?.label ?? "not counted") + (change.isEmpty ? "" : ", flights changed"))
        .accessibilityAddTraits(.isButton)
    }

    /// The date in the corner beside its ring, so a whole month fits under the buttons of Home.
    private func smallCell(_ date: String, _ number: Int, _ day: Day?, _ shown: Bool, changed: Bool) -> some View {
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: 8).fill(Color.brand.opacity(0.05))
            Text("\(number)").font(.system(size: 10, weight: shown ? .bold : .regular)).foregroundColor(changed ? .amber : shown ? .navy : .muted).padding(.leading, 3).padding(.top, 2)
            if let day, shown {
                DayRing(expected: day.expected, covered: day.covered, spotter: day.spotter, driver: day.driver, untimely: day.untimely, inProgress: day.inProgress, size: 32, width: 3.4).id(type + date)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing).padding(1.5)
            }
        }
        .frame(maxWidth: .infinity).frame(height: 41)
        .overlay { if date == today { RoundedRectangle(cornerRadius: 8).stroke(Color.brand, lineWidth: 1.5) } }
        .contentShape(Rectangle())
    }

    /// The days up to today, counted like the website.
    private func days(_ type: String) -> [String: Day] {
        let leg = type == "arrival" ? "Arrivals" : "Departures"
        var late: [String: Set<String>] = [:]
        for record in reply.records.list where !record.outsideDuty.bool && JSON.first(record.movement, record.type, JSON("arrival")) == type {
            let completed = record.completedAt.exists, spotter = record.spotterSubmittedAt.exists
            guard completed || spotter else { continue }
            let timings = [record.submitTiming, record.signTiming.driver] + (spotter ? [record.signTiming.spotter] : [])
            if timings.contains(where: { abs($0.delayMinutes.int) > 180 }) { late[record.date.text + (completed ? "|done" : "|spotter"), default: []].insert(record.flightNo.text) }
        }
        var days: [String: Day] = [:]
        for row in reply.daily.list where row.date.text <= today {
            let date = row.date.text, expected = row["expected" + leg].int
            var day = Day(expected: expected, covered: min(expected, row["covered" + leg].int))
            day.spotter = max(0, min(expected, row["spotter" + leg].int) - day.covered)
            day.driver = max(0, min(expected, row["driver" + leg].int) - day.covered)
            day.untimely = min(day.covered, late[date + "|done"]?.count ?? 0) + min(day.spotter, late[date + "|spotter"]?.count ?? 0)
            day.inProgress = date == today && day.covered < expected
            days[date] = day
        }
        return days
    }

    private var legend: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), alignment: .leading), count: 3), alignment: .leading, spacing: 8) {
            key("Completed") { Circle().fill(Color(hex: 0x258BE8)) }
            key("Untimely") { Circle().fill(Color(hex: 0xE5484D)) }
            key("Spotter Only") { Circle().fill(Color(hex: 0xF7B23B)) }
            key("Driver Only") { Circle().fill(Color(hex: 0x2FB67C)) }
            key("Not done") { Circle().fill(Color(hex: 0xD5DDE7)) }
            key("In progress") { Circle().stroke(Color(hex: 0x9FB0C3), style: StrokeStyle(lineWidth: 2, dash: [2.6, 1.6])) }
        }
        .accessibilityHidden(true)
    }

    private func key<Mark: View>(_ name: String, @ViewBuilder _ mark: () -> Mark) -> some View {
        HStack(spacing: 6) {
            mark().frame(width: 10, height: 10)
            Text(name).font(.caption).foregroundColor(.navy).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
}

/// The flights of one day as blocks: blue completed, orange Spotter only, green Driver only, gray not done; a thin red line inside for untimely ones.
private struct DayRing: View {
    var expected: Int, covered: Int, spotter: Int, driver: Int, untimely: Int
    var inProgress: Bool
    var size: CGFloat = 38, width: CGFloat = 4

    var body: some View {
        Charging { progress in
            let total = Double(expected), done = Double(covered) / total, partly = done + Double(spotter) / total
            let blocks = CGFloat(expected <= 3 ? 12 : expected * 4), block = .pi * (size - width) / blocks
            ZStack {
                ZStack {
                    Circle().stroke(Color(hex: inProgress ? 0xC9D3DF : 0xD5DDE7), style: StrokeStyle(lineWidth: width, dash: inProgress ? [2.2, 1.6] : []))
                    arc(min(1, partly + Double(driver) / total) * progress, 0x2FB67C, width)
                    arc(partly * progress, 0xF7B23B, width)
                    arc(done * progress, 0x258BE8, width)
                }
                .mask { Circle().stroke(style: StrokeStyle(lineWidth: width + 1, dash: [block * 0.84, block * 0.16])).rotationEffect(.degrees(-90)) }
                arc(Double(untimely) / total * progress, 0xE5484D, 1.8).padding(width + 0.5)
                (Text("\(covered)").font(.system(size: size * 0.34, weight: .bold)).foregroundColor(.navy) + Text("/\(expected)").font(.system(size: size * 0.24, weight: .semibold)).foregroundColor(.muted))
                    .monospacedDigit().lineLimit(1).minimumScaleFactor(0.6).padding(.horizontal, width + 2)
            }
            .padding(width / 2)
        }
        .frame(width: size, height: size)
    }

    private func arc(_ end: Double, _ color: UInt32, _ width: CGFloat) -> some View {
        Circle().trim(from: 0, to: end).stroke(Color(hex: color), lineWidth: width).rotationEffect(.degrees(-90))
    }
}
