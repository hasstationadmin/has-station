import SwiftUI

/// The dates a page shows, both included, as the server's yyyy-MM-dd text.
struct Period: Equatable {
    var start: String
    var end: String
    /// The server refuses more.
    static let longest = 93

    private static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/Los_Angeles")!
        return calendar
    }()
    private static let format: DateFormatter = {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = calendar.timeZone
        format.dateFormat = "yyyy-MM-dd"
        return format
    }()
    private static let shown: DateFormatter = {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = calendar.timeZone
        format.dateFormat = "MMM d, yyyy"
        return format
    }()

    static var today: String { format.string(from: Date()) }
    static func add(_ days: Int, to date: String) -> String {
        guard let day = format.date(from: date), let moved = calendar.date(byAdding: .day, value: days, to: day) else { return date }
        return format.string(from: moved)
    }
    static func month(_ month: String) -> Period { Period(start: month + "-01", end: month + "-" + String(format: "%02d", ReportMonth.days(month))) }
    static var justToday: Period { Period(start: today, end: today) }
    static var week: Period { Period(start: add(-6, to: today), end: today) }
    static var thisMonth: Period { Period(start: String(today.prefix(8)) + "01", end: today) }

    var days: Int {
        guard let first = Self.format.date(from: start), let last = Self.format.date(from: end) else { return 0 }
        return (Self.calendar.dateComponents([.day], from: first, to: last).day ?? 0) + 1
    }
    /// yyyy-MM of every month touched.
    var months: [String] {
        var list = [String(start.prefix(7))]
        while let last = list.last, last < end.prefix(7), list.count < 5 { list.append(ReportMonth.step(last, 1)) }
        return list
    }
    var label: String {
        let words = { (date: String) in Self.format.date(from: date).map(Self.shown.string) ?? date }
        if start == end { return words(start) }
        return words(start) + " – " + words(end)
    }
}

/// The website's date range picker: tap the first day, then the last.
struct PeriodPicker: View {
    @Environment(\.dismiss) private var dismiss
    var period: Period
    var done: (Period) -> Void
    @State private var first = ""
    @State private var last = ""
    @State private var month = ""

    private var chosen: Period? { first.isEmpty || last.isEmpty ? nil : Period(start: first, end: last) }
    private var tooLong: Bool { (chosen?.days ?? 0) > Period.longest }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                HStack {
                    Button { month = ReportMonth.step(month, -1) } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }.accessibilityLabel("Previous month")
                    Spacer()
                    Text(ReportMonth.title(month)).font(.headline).foregroundColor(.navy)
                    Spacer()
                    Button { month = ReportMonth.step(month, 1) } label: { Image(systemName: "chevron.right").frame(width: 44, height: 44) }.accessibilityLabel("Next month")
                }
                if !month.isEmpty { grid }
                HStack(spacing: 10) {
                    quick("Today", .justToday)
                    quick("Last 7 days", .week)
                    quick("This month", .thisMonth)
                }
                Text(tooLong ? "Choose up to \(Period.longest) days." : chosen?.label ?? "Now tap the last day.")
                    .font(.subheadline.weight(.semibold)).foregroundColor(tooLong ? .bad : .navy)
                Button("Confirm") { if let chosen { finish(chosen) } }.buttonStyle(FilledButton()).disabled(chosen == nil || tooLong)
            }
            .padding(20)
        }
        .background(PageBackground())
        .navigationTitle("Date range").navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        .onAppear {
            first = period.start
            last = period.end
            month = String(period.end.prefix(7))
        }
    }

    private var grid: some View {
        let blanks = DayFlights.weekday(month + "-01") - 1
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 7), spacing: 6) {
            ForEach(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], id: \.self) { Text($0).font(.caption.weight(.semibold)).foregroundColor(.muted) }
            ForEach(0..<blanks, id: \.self) { index in Color.clear.frame(height: 1).id("blank\(index)") }
            ForEach(1...ReportMonth.days(month), id: \.self) { number in day(number) }
        }
    }

    private func day(_ number: Int) -> some View {
        let date = month + "-" + String(format: "%02d", number)
        let edge = date == first || date == last
        let inside = !last.isEmpty && date >= first && date <= last
        return Button { tap(date) } label: {
            Text("\(number)").font(.body.weight(edge ? .bold : .regular).monospacedDigit())
                .foregroundColor(edge ? .white : .navy)
                .frame(maxWidth: .infinity, minHeight: 44)
                .background { if edge { Circle().fill(Color.brand) } }
                .background { if inside { band(date) } }
                .overlay(alignment: .bottom) { if date == Period.today { Circle().fill(edge ? Color.white : Color.brand).frame(width: 5, height: 5).padding(.bottom, 5) } }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(ReportMonth.title(month)) \(number)")
        .accessibilityAddTraits(edge || inside ? .isSelected : [])
    }

    /// The pale strip between the two ends; at an end it covers only the inner half.
    private func band(_ date: String) -> some View {
        let color = Color.brand.opacity(0.13)
        return HStack(spacing: 0) {
            Rectangle().fill(date == first ? Color.clear : color)
            Rectangle().fill(date == last ? Color.clear : color)
        }
    }

    private func quick(_ title: String, _ value: Period) -> some View {
        Button { finish(value) } label: { Text(title).lineLimit(1).minimumScaleFactor(0.8).frame(maxWidth: .infinity) }.buttonStyle(OutlineButton())
    }

    private func tap(_ date: String) {
        if first.isEmpty || !last.isEmpty { first = date; last = "" }
        else if date < first { last = first; first = date }
        else { last = date }
    }

    private func finish(_ value: Period) {
        done(value)
        dismiss()
    }
}

/// Draws its content while it fills up from 0 to 1 the first time it is seen, like the website's charts.
struct Charging<Content: View>: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var progress = 0.0
    @ViewBuilder var content: (Double) -> Content

    var body: some View {
        ChargeFrame(progress: progress, content: content)
            .onAppear {
                guard progress == 0 else { return }
                if still { progress = 1 } else { withAnimation(.timingCurve(0.22, 0.8, 0.35, 1, duration: 1.6)) { progress = 1 } }
            }
    }
}

private struct ChargeFrame<Content: View>: View, Animatable {
    var progress: Double
    var content: (Double) -> Content
    var animatableData: Double {
        get { progress }
        set { progress = newValue }
    }
    var body: some View { content(progress) }
}
