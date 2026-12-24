import SwiftUI

/// Flights of single days: cancelled, added or flown with another aircraft (the website's pbb-day-flights.js).
/// `data` is any reply with accountFlights, offFlights, extraFlights, dayAircraft, aircraftTypes and canMarkFlights.
struct DayFlights {
    struct Flight: Identifiable, Hashable {
        var type: String
        var number: String
        var time: String
        var extra = false
        var by = ""
        var id: String { type + "|" + number }
    }
    var data: JSON

    /// Monday is 1, as in the saved schedule.
    static func weekday(_ date: String) -> Int {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        let parts = date.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3, let day = calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2])) else { return 1 }
        return (calendar.component(.weekday, from: day) + 5) % 7 + 1
    }

    private func matches(_ row: JSON, _ flight: Flight) -> Bool { row.type.text == flight.type && row.flightNo.text == flight.number }

    /// Weekly flights of that weekday plus the ones added for the date, in time order.
    func flights(_ date: String, _ type: String) -> [Flight] {
        let weekday = Self.weekday(date)
        let weekly = data.accountFlights.list.filter { $0.type.text == type && $0.days.list.contains { $0.int == weekday } }.map { Flight(type: type, number: $0.flightNo.text, time: $0.time.text) }
        let added = data.extraFlights.list.filter { $0.type.text == type && $0.date.text == date }.map { Flight(type: type, number: $0.flightNo.text, time: $0.time.text, extra: true, by: $0.by.text) }
        return (weekly + added).sorted { ($0.time.isEmpty ? "99:99" : $0.time, $0.number) < ($1.time.isEmpty ? "99:99" : $1.time, $1.number) }
    }
    func off(_ date: String, _ flight: Flight) -> JSON? { data.offFlights.list.first { $0.date.text == date && matches($0, flight) } }
    func aircraftChange(_ date: String, _ flight: Flight) -> JSON? { data.dayAircraft.list.first { $0.date.text == date && matches($0, flight) } }
    /// What was signed for this flight; nil when nothing was, or when the reply holds no checklists.
    func state(_ date: String, _ flight: Flight) -> String? {
        let own = data.records.list.filter { $0.date.text == date && !$0.outsideDuty.bool && $0.flightNo.text == flight.number && JSON.first($0.movement, $0.type, JSON("arrival")) == flight.type }
        if own.contains(where: { $0.completedAt.exists }) { return "Completed" }
        if own.contains(where: { $0.spotterSubmittedAt.exists }) { return "Spotter only" }
        return own.contains(where: { $0.driverSubmittedAt.exists || $0.signedAt.driver.exists }) ? "Driver only" : nil
    }
    func regular(_ type: String, _ number: String) -> JSON? { data.accountFlights.list.first { $0.type.text == type && $0.flightNo.text == number } }
    func usualAircraft(_ flight: Flight) -> String { regular(flight.type, flight.number)?.aircraftType.text ?? "" }

    /// The type most flights of this direction use: the default for a new flight number.
    func commonAircraft(_ type: String) -> String {
        let names = data.accountFlights.list.filter { $0.type.text == type }.map(\.aircraftType.text).filter { !$0.isEmpty }
        let count = Dictionary(names.map { ($0, 1) }, uniquingKeysWith: +)
        return names.max { count[$0]! < count[$1]! } ?? ""
    }
    /// The account's own types first.
    func aircraftNames(_ current: String) -> [String] {
        var seen: Set<String> = [""]
        return ([current] + data.accountFlights.list.map(\.aircraftType.text) + data.aircraftTypes.list.map(\.text)).filter { seen.insert($0).inserted }
    }

    /// What differs from the weekly schedule, short enough for a calendar day.
    func summary(_ date: String) -> (arrivals: Int, departures: Int, change: String) {
        let lists = ["arrival", "departure"].map { flights(date, $0) }, all = lists.flatMap { $0 }
        let active = all.filter { off(date, $0) == nil }
        let cancelled = all.count - active.count, added = active.filter(\.extra).count, aircraft = active.contains { !$0.extra && aircraftChange(date, $0) != nil }
        let change = [cancelled > 0 ? "−\(cancelled)" : "", added > 0 ? "+\(added)" : "", aircraft ? "A/C" : ""].filter { !$0.isEmpty }.joined(separator: " ")
        return (active.filter { $0.type == "arrival" }.count, active.filter { $0.type == "departure" }.count, change)
    }
}

/// One day a person tapped.
struct PickedDay: Identifiable { var date: String; var id: String { date } }

/// A month of days with arrivals / departures and what was changed.
struct DayFlightsCalendar: View {
    var data: JSON
    /// yyyy-MM
    var month: String
    var today: String
    /// Days outside it were not loaded; nil means the whole month was.
    var period: Period?
    var pick: (String) -> Void

    var body: some View {
        let flights = DayFlights(data: data), blanks = (DayFlights.weekday(month + "-01") + 2) % 7
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 7), spacing: 4) {
            // The operating week starts on Friday, as in the reports.
            ForEach(["Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu"], id: \.self) { Text($0).font(.caption2.bold()).foregroundColor(.muted) }
            ForEach(0..<blanks, id: \.self) { index in Color.clear.frame(height: 1).id("blank\(index)") }
            ForEach(1...ReportMonth.days(month), id: \.self) { day in cell(flights, day) }
        }
    }

    private func cell(_ flights: DayFlights, _ day: Int) -> some View {
        let date = month + "-" + String(format: "%02d", day), summary = flights.summary(date), changed = !summary.change.isEmpty
        let outside = period.map { date < $0.start || date > $0.end } ?? false
        return Button { pick(date) } label: {
            VStack(spacing: 1) {
                Text("\(day)").font(.subheadline.bold()).foregroundColor(.navy)
                Text(outside ? " " : "\(summary.arrivals)/\(summary.departures)").font(.caption2.monospacedDigit()).foregroundColor(.muted)
                Text(summary.change.isEmpty ? " " : summary.change).font(.system(size: 9, weight: .bold)).foregroundColor(.amber).lineLimit(1).minimumScaleFactor(0.7)
            }
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(changed ? Color.amber.opacity(0.14) : Color.brand.opacity(0.06), in: RoundedRectangle(cornerRadius: 9))
            .overlay { if date == today { RoundedRectangle(cornerRadius: 9).stroke(Color.brand, lineWidth: 2) } }
        }
        .buttonStyle(.plain)
        .disabled(outside).opacity(outside ? 0.35 : 1)
        .accessibilityLabel("Day \(day), \(summary.arrivals) arrivals, \(summary.departures) departures" + (changed ? ", changed" : ""))
    }
}

/// Cancels, adds or changes the flights of one date. Each tap is saved at once, as on the website.
struct DayFlightsView: View {
    @Environment(\.dismiss) private var dismiss
    var station: String
    var account: String
    var date: String
    @State var data: JSON
    /// Loads the parent page again and returns its new reply.
    var reload: () async -> JSON?
    @State private var asking: DayFlights.Flight?
    @State private var typing: DayFlights.Flight?
    @State private var typed = ""
    @State private var adding = false
    @State private var busy = false
    @State private var problem = ""

    private var editable: Bool { data.canMarkFlights.bool }
    private var title: String {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy-MM-dd"
        guard let day = format.date(from: date) else { return date }
        format.dateFormat = "EEE, MMM d"
        return format.string(from: day)
    }

    var body: some View {
        let flights = DayFlights(data: data)
        List {
            Section { Text("\(station) / \(account)" + (editable ? " · Changes apply to this day only" : "")).font(.footnote).foregroundColor(.muted) }
            if !problem.isEmpty { Notice(text: problem, error: true) }
            ForEach(["arrival", "departure"], id: \.self) { type in
                let rows = flights.flights(date, type)
                Section(type == "arrival" ? "Arrivals" : "Departures") {
                    if rows.isEmpty { Text("No flights on this day.").foregroundColor(.muted) }
                    ForEach(rows) { row(flights, $0) }
                }
            }
            if editable { Button { adding = true } label: { Label("Add flight", systemImage: "plus") } }
        }
        .wavePage()
        .disabled(busy)
        .overlay { if busy { ProgressView() } }
        .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
        .toolbar { Button("Done") { dismiss() } }
        .confirmationDialog("Why did \(asking?.number ?? "this flight") not operate?", isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } }), titleVisibility: .visible, presenting: asking) { flight in
            Button("No flight") { Task { await mark(flight, "none") } }
            Button("Cancelled") { Task { await mark(flight, "cancelled") } }
        }
        .alert("Aircraft type", isPresented: Binding(get: { typing != nil }, set: { if !$0 { typing = nil } }), presenting: typing) { flight in
            TextField("B777-300ER", text: $typed).textInputAutocapitalization(.characters).autocorrectionDisabled()
            Button("Save") { Task { await aircraft(flight, typed) } }
            Button("Cancel", role: .cancel) {}
        }
        .sheet(isPresented: $adding) { NavigationStack { AddDayFlightForm(flights: flights, title: title) { try await send("flight-extra", $0) } } }
    }

    @ViewBuilder private func row(_ flights: DayFlights, _ flight: DayFlights.Flight) -> some View {
        let off = flights.off(date, flight), change = flights.aircraftChange(date, flight), usual = flights.usualAircraft(flight)
        let current = change?.aircraftType.text ?? usual
        VStack(alignment: .leading, spacing: 8) {
            Toggle(isOn: Binding(get: { off == nil }, set: { on in if on { Task { await mark(flight, nil) } } else { asking = flight } })) {
                HStack { Text(flight.number).font(.headline).foregroundColor(.navy).strikethrough(off != nil); Text(flight.time.isEmpty ? "—" : flight.time).foregroundColor(.muted).monospacedDigit() }
            }
            .disabled(!editable)
            if off == nil, let state = flights.state(date, flight) { Text(state).font(.footnote).foregroundColor(.muted) }
            if let off { note((off.reason.text == "cancelled" ? "Cancelled" : "No flight") + " · not counted", off.by) } else {
                HStack {
                    Text("Aircraft").foregroundColor(.muted)
                    Spacer()
                    if editable {
                        Menu(current.isEmpty ? "Not set" : current) {
                            ForEach(flights.aircraftNames(current), id: \.self) { name in Button { if name != current { Task { await aircraft(flight, name) } } } label: { if name == current { Label(name, systemImage: "checkmark") } else { Text(name) } } }
                            Button("Other…") { typed = ""; typing = flight }
                        }
                    } else { Text(current.isEmpty ? "—" : current).foregroundColor(.navy) }
                }
                .font(.subheadline)
                if let change, !flight.extra { note("Aircraft changed for this day" + (usual.isEmpty ? "" : " · usually \(usual)"), change.by) }
            }
            if flight.extra {
                HStack {
                    note("Added for this day", JSON(flight.by))
                    Spacer()
                    if editable { Button("Remove", role: .destructive) { Task { await remove(flight) } }.font(.footnote) }
                }
            }
        }
        .buttonStyle(.borderless)
    }

    private func note(_ text: String, _ by: JSON) -> some View { Text(by.text.isEmpty ? text : text + " · " + by.text).font(.footnote).foregroundColor(.amber) }

    private func mark(_ flight: DayFlights.Flight, _ reason: String?) async { await run("flight-off", ["type": flight.type, "flightNo": flight.number, "reason": reason ?? NSNull()]) }
    private func aircraft(_ flight: DayFlights.Flight, _ name: String) async { await run("flight-aircraft", ["type": flight.type, "flightNo": flight.number, "aircraftType": name]) }
    private func remove(_ flight: DayFlights.Flight) async { await run("flight-extra", ["type": flight.type, "flightNo": flight.number, "time": "", "remove": true]) }

    private func run(_ path: String, _ body: [String: Any]) async {
        do { try await send(path, body) } catch { problem = error.localizedDescription }
    }

    private func send(_ path: String, _ body: [String: Any]) async throws {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        _ = try await API.shared.load("/has-pbb-api/dashboard/" + path, body: body.merging(["station": station, "account": account, "date": date]) { $1 })
        if let latest = await reload() { data = latest } else { problem = "Saved. Close this page and pull down to see the change." }
    }
}

private struct AddDayFlightForm: View {
    @Environment(\.dismiss) private var dismiss
    var flights: DayFlights
    var title: String
    var save: ([String: Any]) async throws -> Void
    @State private var type = "arrival"
    @State private var number = ""
    @State private var time = ""
    @State private var aircraft = ""
    @State private var picked = false
    @State private var busy = false
    @State private var problem = ""

    private var clean: String { number.filter { !$0.isWhitespace }.uppercased() }
    /// "0930" is accepted for 09:30.
    private var clock: String {
        let text = time.trimmingCharacters(in: .whitespaces)
        return text.count == 4 && text.allSatisfy(\.isNumber) ? text.prefix(2) + ":" + text.suffix(2) : text
    }

    var body: some View {
        Form {
            if !problem.isEmpty { Notice(text: problem, error: true) }
            Picker("Direction", selection: $type) { Text("Arrival").tag("arrival"); Text("Departure").tag("departure") }.pickerStyle(.segmented)
            Section {
                TextField("Flight number", text: $number).textInputAutocapitalization(.characters).autocorrectionDisabled()
                TextField((type == "arrival" ? "STA" : "STD") + " HH:MM", text: $time).keyboardType(.numbersAndPunctuation)
                HStack {
                    TextField("Aircraft type", text: Binding(get: { aircraft }, set: { aircraft = $0; picked = true })).textInputAutocapitalization(.characters).autocorrectionDisabled()
                    Menu { ForEach(flights.aircraftNames(aircraft), id: \.self) { name in Button(name) { aircraft = name; picked = true } } } label: { Image(systemName: "list.bullet").frame(width: 44, height: 32) }.accessibilityLabel("Choose aircraft type")
                }
            } footer: { Text("A regular flight number fills in its usual time and aircraft.") }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Add flight · \(title)").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { if busy { ProgressView() } else { Button("Add") { Task { await add() } }.disabled(clean.isEmpty) } }
        }
        .onAppear(perform: fill)
        .onChange(of: number) { _ in fill() }
        .onChange(of: type) { _ in fill() }
    }

    private func fill() {
        let known = flights.regular(type, clean)
        if time.isEmpty, let usual = known?.time.text { time = usual }
        if !picked { aircraft = JSON.first(known?.aircraftType ?? JSON(), JSON(flights.commonAircraft(type))) }
    }

    private func add() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            try await save(["type": type, "flightNo": clean, "time": clock, "aircraftType": aircraft.trimmingCharacters(in: .whitespaces).uppercased(), "remove": false])
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

/// Modify Flights in Flight Configuration: one month of this account.
struct ModifyFlightsSection: View {
    var scope: Workspace
    @State private var month = ReportStore.thisMonth
    @State private var reply: JSON?
    @State private var problem = ""
    @State private var day: PickedDay?

    var body: some View {
        Section {
            ReportMonthBar(month: $month)
            if !problem.isEmpty { LoadProblem(text: problem) { Task { _ = await load() } } }
            if let reply { DayFlightsCalendar(data: reply, month: month, today: reply.today.text) { day = PickedDay(date: $0) } }
            else if problem.isEmpty { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
        } footer: {
            if let reply { Text("Arrivals / departures each day. " + (reply.canMarkFlights.bool ? "Tap a day to cancel or add a flight or change its aircraft. Changes also show in QA." : "Only the Business Manager of this account or an administrator can change flights.")) }
        }
        .task(id: month + scope.label) { reply = nil; _ = await load() }
        .sheet(item: $day) { picked in if let reply { NavigationStack { DayFlightsView(station: scope.station, account: scope.account, date: picked.date, data: reply) { await load() } } } }
    }

    private func load() async -> JSON? {
        let wanted = month
        do {
            let latest = try await API.shared.load("/has-pbb-api/dashboard/flight-days?station=\(scope.station)&account=\(scope.account)&month=\(wanted)")
            guard wanted == month, !Task.isCancelled else { return nil }
            reply = latest
            problem = ""
            return latest
        } catch {
            if wanted == month, !Task.isCancelled { problem = error.localizedDescription }
            return nil
        }
    }
}
