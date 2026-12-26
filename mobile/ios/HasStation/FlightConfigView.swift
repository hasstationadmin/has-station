import SwiftUI

private struct FlightLeg: Equatable {
    var flightNo = ""
    var time = ""
    var aircraftType = ""
    var days: Set<Int> = []

    init() {}
    init(_ saved: JSON) {
        flightNo = saved.flightNo.text
        time = JSON.first(saved.time, saved.standardTime)
        aircraftType = saved.aircraftType.text
        days = Set(saved.days.list.map(\.int))
    }
    /// "0930" is accepted for 09:30.
    var clock: String {
        let text = time.trimmingCharacters(in: .whitespaces)
        return text.count == 4 && text.allSatisfy(\.isNumber) ? text.prefix(2) + ":" + text.suffix(2) : text
    }
    var body: [String: Any] { ["flightNo": flightNo.trimmingCharacters(in: .whitespaces).uppercased(), "time": clock, "aircraftType": aircraftType.trimmingCharacters(in: .whitespaces).uppercased(), "days": days.sorted()] }
    var problem: String? {
        let flight = flightNo.trimmingCharacters(in: .whitespaces).uppercased()
        if flight.isEmpty != days.isEmpty { return flight.isEmpty ? "Enter a flight number for the chosen operating days." : "Choose at least one operating day (M–SU) for \(flight)." }
        if !clock.isEmpty, clock.range(of: "^([01][0-9]|2[0-3]):[0-5][0-9]$", options: .regularExpression) == nil { return "Enter the time for \(flight) as HH:MM." }
        return nil
    }
}

private struct FlightPair: Identifiable, Equatable {
    var id = UUID().uuidString.lowercased()
    var inbound = FlightLeg()
    var outbound = FlightLeg()
}

/// The website's Config box for one account: PBB IDs, the weekly flight schedule and changes to single days.
struct FlightConfigView: View {
    var scope: Workspace
    var inSheet = false
    var inWorkspace = false
    @State var part = Self.firstPart
    var saved: () async -> Void = {}
    @Environment(\.dismiss) private var dismiss
    @State private var reply: JSON?
    @State private var pairs: [FlightPair] = []
    @State private var original: [FlightPair] = []
    @State private var problem = ""
    @State private var message = ""
    @State private var busy = false
    @State private var askDiscard = false
    @StateObject private var days = DayFlightsMonth()
    #if DEBUG
    static let firstPart = Demo.step.hasPrefix("modify") ? Part.days : Demo.step == "config" ? .employees : .flights
    #else
    static let firstPart = Part.flights
    #endif
    enum Part { case employees, flights, days }
    private static let dayNames = ["M", "T", "W", "TH", "F", "SA", "SU"]
    private static let dayTitles = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

    private var path: String { "/has-pbb-api/dashboard/config?station=\(scope.station)&account=\(scope.account)" }
    private var editable: Bool { reply != nil && reply?.readOnly.bool != true }

    var body: some View {
        Form {
            Picker("View", selection: $part) {
                Text("Employees").tag(Part.employees)
                Text("Flight Config").tag(Part.flights)
                Text("Modify Flights").tag(Part.days)
            }
            .pickerStyle(.segmented).listRowBackground(Color.clear)
            switch part {
            case .employees: PBBEmployeesSection(scope: scope, saved: saved)
            case .flights: weekly
            case .days: ModifyFlightsSection(scope: scope, days: days)
            }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Config · \(scope.label)").navigationBarTitleDisplayMode(.inline)
        .modifier(ConfigBar(title: scope.label, inWorkspace: inWorkspace, changed: pairs != original))
        .interactiveDismissDisabled(pairs != original)
        .toolbar {
            if pairs != original { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { askDiscard = true } } }
            else if inSheet { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
            if editable, part == .flights || pairs != original { ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save(season: nil) } }.disabled(busy || pairs == original) } }
        }
        .confirmationDialog("Discard unsaved schedule changes?", isPresented: $askDiscard, titleVisibility: .visible) { Button("Discard", role: .destructive) { dismiss() } }
        .task(id: scope) { await load() }
        .task(id: "\(part == .days)|\(days.month)|\(scope.label)") {
            guard part == .days else { return }
            days.reply = nil
            _ = await days.load(scope)
            #if DEBUG
            if Demo.step == "modifytap" { days.day = PickedDay(date: days.month + "-02") }
            #endif
        }
        .sheet(item: $days.day) { picked in
            NavigationStack { DayFlightsView(station: scope.station, account: scope.account, date: picked.date, data: days.reply ?? JSON()) { await days.load(scope) } }
        }
    }

    @ViewBuilder private var weekly: some View {
        if reply == nil, problem.isEmpty { ProgressView() }
        ForEach($pairs) { $pair in
            Section {
                leg("Arrival", "STA", $pair.inbound)
                leg("Departure", "STD", $pair.outbound)
                if editable { Button("Remove these flights", role: .destructive) { pairs.removeAll { $0.id == pair.id } } }
            }
        }
        if reply != nil, pairs.isEmpty { Text("No schedules configured. Add a flight schedule to begin.").foregroundColor(.muted) }
        if editable {
            Button { pairs.append(FlightPair()) } label: { Label("Add flight schedule", systemImage: "plus") }
            if let season = reply?.season, season.exists, season.days.int <= 7 { Button("Save & confirm next season") { Task { await save(season: season.id) } } }
        }
        if !problem.isEmpty { Notice(text: problem, error: true) }
        if !message.isEmpty { Notice(text: message) }
    }

    @ViewBuilder private func leg(_ title: String, _ clock: String, _ leg: Binding<FlightLeg>) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.headline).foregroundColor(.navy)
            HStack {
                TextField("Flight number", text: leg.flightNo).textInputAutocapitalization(.characters).autocorrectionDisabled()
                TextField("\(clock) HH:MM", text: leg.time).keyboardType(.numbersAndPunctuation).multilineTextAlignment(.trailing)
            }
            HStack {
                TextField("Aircraft type", text: leg.aircraftType).textInputAutocapitalization(.characters).autocorrectionDisabled()
                Menu {
                    ForEach(reply?.aircraftTypes.list.flatMap { $0.types.list.map(\.text) } ?? [], id: \.self) { type in Button(type) { leg.wrappedValue.aircraftType = type } }
                } label: { Image(systemName: "list.bullet").frame(width: 44, height: 32) }.accessibilityLabel("Choose aircraft type")
            }
            HStack(spacing: 5) {
                ForEach(1...7, id: \.self) { day in
                    let on = leg.wrappedValue.days.contains(day)
                    Button { if on { leg.wrappedValue.days.remove(day) } else { leg.wrappedValue.days.insert(day) } } label: {
                        Text(Self.dayNames[day - 1]).font(.footnote.bold()).foregroundColor(on ? .white : .muted).frame(maxWidth: .infinity, minHeight: 40).background(on ? Color.brand : Color.muted.opacity(0.12), in: RoundedRectangle(cornerRadius: 9))
                    }
                    .buttonStyle(.plain).accessibilityLabel(Self.dayTitles[day - 1]).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
        .padding(.vertical, 6)
        .disabled(!editable)
    }

    private func load() async {
        do { show(try await API.shared.load(path)); problem = "" }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func show(_ latest: JSON) {
        reply = latest
        pairs = latest.pairs.list.filter { $0.station.text == scope.station && $0.account.text == scope.account }.map { FlightPair(id: $0.id, inbound: FlightLeg($0.inbound), outbound: FlightLeg($0.outbound)) }
        original = pairs
    }

    private func save(season: String?) async {
        message = ""
        if let wrong = pairs.lazy.flatMap({ [$0.inbound, $0.outbound] }).compactMap(\.problem).first { problem = wrong; return }
        busy = true
        defer { busy = false }
        problem = ""
        var body: [String: Any] = ["revision": reply?.revision.int ?? 0, "pairs": pairs.filter { !$0.inbound.flightNo.isEmpty || !$0.outbound.flightNo.isEmpty }.map { ["id": $0.id, "station": scope.station, "account": scope.account, "inbound": $0.inbound.body, "outbound": $0.outbound.body] as [String: Any] }]
        if let season { body["confirmSeason"] = season }
        do {
            _ = try await API.shared.load(path, body: body)
            await load()
            message = "Flight schedule saved."
            await saved()
        } catch { problem = error.localizedDescription }
    }
}

private struct ConfigBar: ViewModifier {
    var title: String
    var inWorkspace: Bool
    var changed: Bool

    @ViewBuilder func body(content: Content) -> some View {
        if inWorkspace { content.modifier(WorkspaceCrumb(parent: "Config", title: title, canLeave: !changed)) }
        else { content.navigationBarBackButtonHidden(changed) }
    }
}
