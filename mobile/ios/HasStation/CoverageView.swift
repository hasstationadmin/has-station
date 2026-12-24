import SwiftUI
import QuickLook

private struct Coverage {
    var expected = 0, covered = 0, spotter = 0, driver = 0, untimely = 0
    /// Rounded like the website; nil when nothing was scheduled.
    var rate: Int? { expected > 0 ? min(100, Int((Double(covered) / Double(expected) * 100).rounded())) : nil }

    static func + (a: Coverage, b: Coverage) -> Coverage {
        Coverage(expected: a.expected + b.expected, covered: a.covered + b.covered, spotter: a.spotter + b.spotter, driver: a.driver + b.driver, untimely: a.untimely + b.untimely)
    }
}

/// Jet Bridge checklist coverage. The dashboard shows this person's accounts; QA shows every account they may audit.
struct CoverageView: View {
    var qa: Bool
    @EnvironmentObject private var session: Session
    @State private var month = Date()
    @State private var station = "ALL"
    @State private var account = "ALL"
    @State private var reply: JSON?
    @State private var problem = ""
    @State private var loading = false
    @State private var document: URL?
    @State private var opening = ""
    @State private var marking: JSON?
    @State private var day: PickedDay?
    @State private var editingFlights = false
    @State private var canOperate = false
    @State private var choosingAccounts = false
    @State private var settingDuties = false

    private static let pacific: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/Los_Angeles")!
        return calendar
    }()
    private static let dayFormat: DateFormatter = {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone(identifier: "America/Los_Angeles")
        format.dateFormat = "yyyy-MM-dd"
        return format
    }()

    private var today: String { Self.dayFormat.string(from: Date()) }
    private var oneAccount: Bool { reply.map { $0.station.text != "ALL" && $0.account.text != "ALL" } ?? false }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 16) {
                monthBar
                if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
                if let reply {
                    if reply.station.text != "ALL" { path(reply) }
                    summary(reply)
                    if !oneAccount, reply.station.text == "LAX", reply.canManageOpsDuty.bool { Button("OPS duties") { settingDuties = true }.buttonStyle(OutlineButton()) }
                    if oneAccount { accountPage(reply) } else { groups(reply) }
                } else if problem.isEmpty { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
            }
            .padding(16)
        }
        .refreshable { await load() }
        .background(PageBackground())
        .navigationTitle(qa ? "QA" : "PBB Dashboard")
        .toolbar {
            if loading, reply != nil { ProgressView() }
            if qa, canOperate { Button { choosingAccounts = true } label: { Image(systemName: "slider.horizontal.3") }.accessibilityLabel("Accounts shown in QA") }
        }
        .modifier(PagePermissionButton(title: qa ? "QA permissions" : "PBB Dashboard permissions", path: "/has-pbb-api/dashboard/" + (qa ? "qa-permissions" : "page-permissions")))
        .task { if qa { canOperate = (try? await API.shared.load("/has-pbb-api/dashboard/qa-access"))?.canOperate.bool ?? false } }
        .sheet(isPresented: $choosingAccounts) { NavigationStack { QAAccountsForm { await load() } } }
        .task(id: "\(Self.dayFormat.string(from: month))|\(station)|\(account)|\(session.workspace?.label ?? "")") { await load() }
        .quickLookPreview($document)
        .confirmationDialog("Why did this flight not operate?", isPresented: Binding(get: { marking != nil }, set: { if !$0 { marking = nil } }), titleVisibility: .visible, presenting: marking) { flight in
            Button("No flight") { Task { await mark(flight, "none") } }
            Button("Cancelled") { Task { await mark(flight, "cancelled") } }
        }
        .sheet(isPresented: $settingDuties) { NavigationStack { OpsDutiesForm { await load() } } }
        .sheet(item: $day) { picked in
            if let reply { NavigationStack { DayFlightsView(station: reply.station.text, account: reply.account.text, date: picked.date, data: reply) { await load(); return self.reply } } }
        }
        .sheet(isPresented: $editingFlights) { NavigationStack { FlightConfigView(scope: Workspace(station: station, account: account)) { await load() } } }
    }

    // MARK: Month and place

    private var monthBar: some View {
        HStack {
            Button { step(-1) } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }.accessibilityLabel("Previous month")
            Spacer()
            Text(month.formatted(Date.FormatStyle(timeZone: Self.pacific.timeZone).month(.wide).year())).font(.headline).foregroundColor(.navy)
            Spacer()
            Button { step(1) } label: { Image(systemName: "chevron.right").frame(width: 44, height: 44) }.accessibilityLabel("Next month")
        }
        .card(6)
    }

    private func step(_ months: Int) {
        let first = Self.pacific.date(from: Self.pacific.dateComponents([.year, .month], from: month)) ?? month
        month = Self.pacific.date(byAdding: .month, value: months, to: first) ?? month
    }

    private func path(_ reply: JSON) -> some View {
        HStack {
            if account != "ALL" { Button("← All accounts in \(station)") { account = "ALL" } }
            else if station != "ALL" { Button("← All stations") { station = "ALL" } }
            Spacer()
            Text(reply.account.text == "ALL" ? reply.station.text : reply.station.text + " / " + reply.account.text).font(.headline).foregroundColor(.navy)
        }
        .font(.subheadline.weight(.semibold))
    }

    // MARK: Totals

    /// Today counts only the flights already started, as on the website.
    private func coverage(_ row: JSON) -> Coverage {
        var expected = row.expectedFlights.int
        if let index = reply?.daily.list.firstIndex(where: { $0.date.text == (reply?.drivers.today.text ?? today) }), row.days.list.indices.contains(index) {
            let day = row.days.list[index].list.map(\.int)
            for start in [0, 4] where day.count >= start + 4 { expected -= max(0, day[start] - day[start + 1] - day[start + 2] - day[start + 3]) }
        }
        return Coverage(expected: max(0, expected), covered: row.coveredFlights.int, spotter: row.spotterPartialFlights.int, driver: row.driverPartialFlights.int, untimely: row.untimelyCovered.int + row.untimelySpotter.int)
    }

    private func summary(_ reply: JSON) -> some View {
        // A flight shared with LAX/OPS sits under two accounts; flightScopes counts it once.
        let total = (reply.flightScopes.exists ? reply.flightScopes : reply.byScope).list.map(coverage).reduce(Coverage(), +)
        return VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 20) {
                Ring(value: total, size: 116)
                VStack(alignment: .leading, spacing: 8) {
                    legend("Completed", total.covered, Color(hex: 0x258BE8))
                    legend("Untimely", total.untimely, Color(hex: 0xE5484D))
                    legend("Spotter only", total.spotter, Color(hex: 0xF5A524))
                    legend("Driver only", total.driver, Color(hex: 0x2FB67C))
                }
            }
            Text("\(total.covered) of \(total.expected) scheduled flights completed. Today counts only flights already started.").font(.footnote).foregroundColor(.muted)
        }
        .card()
    }

    private func legend(_ title: String, _ count: Int, _ color: Color) -> some View {
        HStack(spacing: 8) {
            RoundedRectangle(cornerRadius: 3).fill(color).frame(width: 12, height: 12)
            Text(title).foregroundColor(.navy)
            Spacer()
            Text("\(count)").bold().foregroundColor(.navy).monospacedDigit()
        }
        .font(.subheadline)
    }

    private func groups(_ reply: JSON) -> some View {
        let byAccount = reply.station.text != "ALL"
        let groups = Dictionary(grouping: reply.byScope.list) { byAccount ? $0.account.text : $0.station.text }.mapValues { $0.map(coverage).reduce(Coverage(), +) }
        // LAX first, then places with scheduled flights; the LAX/OPS box comes last.
        let order = groups.keys.sorted { a, b in
            let first = (a == "LAX" ? 0 : 1, groups[a]!.expected > 0 ? 0 : 1, a == "OPS" ? 1 : 0, a), second = (b == "LAX" ? 0 : 1, groups[b]!.expected > 0 ? 0 : 1, b == "OPS" ? 1 : 0, b)
            return first < second
        }
        return LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 12)], spacing: 12) {
            ForEach(order, id: \.self) { key in
                Button { if byAccount { station = reply.station.text; account = key } else { station = key } } label: {
                    VStack(spacing: 10) {
                        Text(key).font(.headline).foregroundColor(.navy)
                        Ring(value: groups[key]!, size: 74)
                    }
                    .frame(maxWidth: .infinity).card(12)
                }
                .buttonStyle(.plain)
            }
        }
    }

    // MARK: One account

    @ViewBuilder private func accountPage(_ reply: JSON) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Flight schedule").font(.headline).foregroundColor(.navy)
                Spacer()
                if reply.canEditFlights.bool { Button("Edit") { station = reply.station.text; account = reply.account.text; editingFlights = true } }
            }
            if reply.accountFlights.list.isEmpty { Text("No flights configured.").foregroundColor(.muted) }
            ForEach(Array(reply.accountFlights.list.enumerated()), id: \.offset) { _, flight in FlightLine(flight: flight, airline: reply.account.text == "OPS" ? flight.account.text : "") }
            if !reply.opsFlights.list.isEmpty { Text("Done by LAX/OPS: " + reply.opsFlights.list.map(\.flightNo.text).joined(separator: ", ")).font(.footnote).foregroundColor(.muted) }
        }
        .card()
        FlightCompletion(reply: reply, today: reply.drivers.today.text.isEmpty ? today : reply.drivers.today.text)
        let missing = reply.missing.list.filter { $0.date.text <= today }
        if !missing.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text("Not completed · \(missing.count)").font(.headline).foregroundColor(.navy)
                ForEach(Array(missing.reversed().enumerated()), id: \.offset) { _, flight in
                    HStack {
                        Text(flight.date.text).monospacedDigit()
                        Text(flight.flightNo.text).bold()
                        Text(flight.type.text.capitalized).foregroundColor(.muted)
                        Spacer()
                        if reply.canMarkFlights.bool { Button("Did not operate") { marking = flight }.font(.footnote) }
                    }
                    .font(.subheadline).foregroundColor(.navy).frame(minHeight: 34)
                }
            }
            .card()
        }
        if reply.offFlights.exists {
            VStack(alignment: .leading, spacing: 12) {
                Text("Flights by day").font(.headline).foregroundColor(.navy)
                DayFlightsCalendar(data: reply, month: String(reply.start.text.prefix(7)), today: today) { day = PickedDay(date: $0) }
                Text("Arrivals / departures each day." + (reply.canMarkFlights.bool ? " Tap a day to cancel or add a flight or change its aircraft." : "")).font(.footnote).foregroundColor(.muted)
            }
            .card()
        }
        Text("Checklist details").font(.headline).foregroundColor(.navy)
        if reply.records.list.isEmpty { Text("No checklists this month.").foregroundColor(.muted) }
        ForEach(reply.records.list.reversed()) { record in recordCard(record) }
        if !reply.drivers["list"].list.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text("Valid PBB drivers").font(.headline).foregroundColor(.navy)
                ForEach(reply.drivers["list"].list) { driver in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(driver.name.text).font(.subheadline.bold()).foregroundColor(.navy)
                        Text(driver.licenses.list.map { license in
                            license.expiry.text == "9999-12-31" ? "Training completion confirmed." : JSON.joined(license.terminal, license.expiry, by: " ")
                        }.joined(separator: " · ")).font(.footnote).foregroundColor(.muted)
                    }
                }
            }
            .card()
        }
    }

    private func recordCard(_ record: JSON) -> some View {
        let movement = ["arrival": "Arrival", "departure": "Departure", "tow-off": "Tow Off", "tow-in": "Tow In"][JSON.first(record.movement, record.type)] ?? "Arrival"
        let state = record.completedAt.exists ? "Completed" : record.spotterSubmittedAt.exists ? "Spotter only" : record.driverSubmittedAt.exists ? "Driver only" : "In progress"
        let delays = [record.submitTiming, record.signTiming.driver, record.signTiming.spotter].map(\.delayMinutes.int)
        let untimely = !movement.hasPrefix("Tow") && state != "In progress" && delays.contains { abs($0) > 180 }
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("\(record.flightNo.text) · \(movement)").font(.headline).foregroundColor(.navy)
                Spacer()
                StateBadge(text: state)
            }
            Text([record.airline.text == record.account.text ? "" : record.airline.text, record.date.text, "Gate " + record.gate.text, record.bridge.text].filter { !$0.isEmpty }.joined(separator: " · ")).font(.subheadline).foregroundColor(.muted)
            if record.outsideDuty.bool { Text("Not an OPS duty · not counted").font(.footnote.bold()).foregroundColor(.amber) }
            ForEach(["driver", "spotter"], id: \.self) { role in
                let name = record.operators[role].text, waiting = record.pendingOperators[role].name.text, other = record.otherRoles[role].text
                HStack {
                    Text(role.capitalized).foregroundColor(.muted)
                    Spacer()
                    Text(!other.isEmpty ? "Done by " + other : !name.isEmpty ? JSON.joined(record.operators[role], JSON(record.signedAt[role].pacificTime), by: " · ") : waiting.isEmpty ? "—" : waiting + " — not signed").foregroundColor(.navy).multilineTextAlignment(.trailing)
                }
                .font(.footnote)
            }
            HStack {
                if untimely { Label("Untimely", systemImage: "clock.badge.exclamationmark").font(.footnote.bold()).foregroundColor(.bad) }
                Spacer()
                if record.pdfAvailable.bool, !record.pdfPart.text.isEmpty {
                    Button { Task { await openPDF(record) } } label: { if opening == record.id { ProgressView() } else { Label(["driver": "Driver PDF", "spotter": "Spotter PDF"][record.pdfPart.text] ?? "PDF", systemImage: "doc.richtext") } }.frame(minHeight: 44).disabled(!opening.isEmpty)
                }
            }
        }
        .card(14)
    }

    // MARK: Loading and saving

    private func load() async {
        loading = true
        defer { loading = false }
        let parts = Self.pacific.dateComponents([.year, .month], from: month)
        guard let first = Self.pacific.date(from: parts), let days = Self.pacific.range(of: .day, in: .month, for: first)?.count else { return }
        let start = Self.dayFormat.string(from: first), end = start.prefix(8) + String(format: "%02d", days)
        do {
            let latest = try await API.shared.load("/has-pbb-api/dashboard?start=\(start)&end=\(end)&station=\(station)&account=\(account)" + (qa ? "&qa=1" : ""))
            guard !Task.isCancelled else { return }
            reply = latest
            problem = ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription; reply = nil } }
    }

    private func openPDF(_ record: JSON) async {
        opening = record.id
        defer { opening = "" }
        do { document = try await API.shared.file("/has-pbb-api/dashboard/records/\(record.id)/pdf" + (qa ? "?qa=1" : ""), name: "\(record.flightNo.text)-\(record.date.text).pdf") }
        catch { problem = error.localizedDescription }
    }

    private func mark(_ flight: JSON, _ reason: String?) async {
        guard let reply else { return }
        do {
            _ = try await API.shared.load("/has-pbb-api/dashboard/flight-off", body: ["station": reply.station.text, "account": reply.account.text, "date": flight.date.text, "type": flight.type.text, "flightNo": flight.flightNo.text, "reason": reason ?? NSNull()])
            await load()
        } catch { problem = error.localizedDescription }
    }
}

/// How often each flight number was completed this month (the website's Flight completion).
private struct FlightCompletion: View {
    var reply: JSON
    var today: String

    private struct Line: Identifiable {
        var id: String
        var number: String
        var type: String
        var time: String
        var due = 0, done = 0, spotter = 0, driver = 0
    }

    var body: some View {
        let rows = lines()
        if !rows.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                Text("Flight completion").font(.headline).foregroundColor(.navy)
                ForEach(rows) { row($0) }
            }
            .card()
        }
    }

    private func row(_ line: Line) -> some View {
        let rate = line.due > 0 ? "\(Int((Double(line.done) / Double(line.due) * 100).rounded()))%" : "—"
        var parts = ["\(line.done) / \(line.due) completed"]
        if line.spotter > 0 { parts.append("\(line.spotter) Spotter only") }
        if line.driver > 0 { parts.append("\(line.driver) Driver only") }
        let total = Double(max(1, line.due))
        return VStack(alignment: .leading, spacing: 5) {
            HStack {
                Image(systemName: line.type == "arrival" ? "airplane.arrival" : "airplane.departure").foregroundColor(.brand).accessibilityLabel(line.type)
                Text(line.number).bold()
                Text(line.time).foregroundColor(.muted)
                Spacer()
                Text(rate).bold().monospacedDigit()
            }
            .font(.subheadline).foregroundColor(.navy)
            GeometryReader { space in
                HStack(spacing: 0) {
                    Color(hex: 0x258BE8).frame(width: space.size.width * Double(line.done) / total)
                    Color(hex: 0xF5A524).frame(width: space.size.width * Double(line.spotter) / total)
                    Color(hex: 0x2FB67C).frame(width: space.size.width * Double(line.driver) / total)
                    Color(hex: 0xDBE8F5)
                }
            }
            .frame(height: 8).clipShape(Capsule()).accessibilityHidden(true)
            Text(parts.joined(separator: " · ")).font(.footnote).foregroundColor(.muted)
        }
    }

    /// Every flown date up to today counts once; a flight still open today is left out.
    private func lines() -> [Line] {
        let flights = DayFlights(data: reply)
        var found: [String: Line] = [:]
        for date in reply.daily.list.map(\.date.text) where date <= today {
            for flight in flights.flights(date, "arrival") + flights.flights(date, "departure") where flights.off(date, flight) == nil {
                let state = flights.state(date, flight)
                if date == today, state == nil { continue }
                var line = found[flight.id] ?? Line(id: flight.id, number: flight.number, type: flight.type, time: flight.time)
                line.due += 1
                switch state {
                case "Completed": line.done += 1
                case "Spotter only": line.spotter += 1
                case "Driver only": line.driver += 1
                default: break
                }
                found[flight.id] = line
            }
        }
        return found.values.sorted { ($0.type, $0.time, $0.number) < ($1.type, $1.time, $1.number) }
    }
}

private struct Ring: View {
    var value: Coverage
    var size: CGFloat

    var body: some View {
        let total = Double(max(value.expected, 1)), width = size * 0.11
        let done = min(1, Double(value.covered) / total), spotter = min(1, done + Double(value.spotter) / total), driver = min(1, spotter + Double(value.driver) / total)
        ZStack {
            Circle().stroke(Color(hex: 0xDBE8F5), lineWidth: width)
            arc(driver, Color(hex: 0x2FB67C), width)
            arc(spotter, Color(hex: 0xF5A524), width)
            arc(done, Color(hex: 0x258BE8), width)
            if value.untimely > 0 { arc(min(1, Double(value.untimely) / total), Color(hex: 0xE5484D), width * 0.45).padding(width * 1.2) }
            Text(value.rate.map { "\($0)%" } ?? "—").font(.system(size: size * 0.2, weight: .bold)).foregroundColor(Color(hex: 0x205F9E))
        }
        .padding(width / 2)
        .frame(width: size, height: size)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(value.rate.map { "\($0) percent covered" } ?? "No scheduled flights")
    }

    private func arc(_ end: Double, _ color: Color, _ width: CGFloat) -> some View {
        Circle().trim(from: 0, to: end).stroke(color, lineWidth: width).rotationEffect(.degrees(-90))
    }
}

struct FlightLine: View {
    var flight: JSON
    /// Shown when several airlines share the list (LAX/OPS).
    var airline = ""
    var body: some View {
        let days = Set(flight.days.list.map(\.int)), names = ["M", "T", "W", "TH", "F", "SA", "SU"]
        HStack(spacing: 10) {
            Image(systemName: flight.type.text == "arrival" ? "airplane.arrival" : "airplane.departure").foregroundColor(.brand).accessibilityLabel(flight.type.text)
            VStack(alignment: .leading, spacing: 2) {
                Text(airline.isEmpty ? flight.flightNo.text : flight.flightNo.text + " · " + airline).font(.subheadline.bold()).foregroundColor(.navy)
                Text(days.count == 7 ? "Daily" : days.sorted().compactMap { names.indices.contains($0 - 1) ? names[$0 - 1] : nil }.joined(separator: " ")).font(.footnote).foregroundColor(.muted)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text(flight.time.text.isEmpty ? "—" : flight.time.text).font(.subheadline.monospacedDigit()).foregroundColor(.navy)
                Text(flight.aircraftType.text).font(.footnote).foregroundColor(.muted)
            }
        }
    }
}

/// Which accounts count in QA coverage and totals.
private struct QAAccountsForm: View {
    @Environment(\.dismiss) private var dismiss
    var saved: () async -> Void
    @State private var reply: JSON?
    @State private var hidden: Set<Workspace> = []
    @State private var query = ""
    @State private var problem = ""
    @State private var busy = false

    private var options: [Workspace] { reply.map { PermissionDraft.scopes($0.accounts) } ?? [] }

    var body: some View {
        let shown = options.filter { query.isEmpty || $0.label.localizedCaseInsensitiveContains(query) }
        List {
            if !problem.isEmpty { Notice(text: problem, error: true) }
            ForEach(Array(Set(shown.map(\.station))).sorted(), id: \.self) { station in
                Section(station) {
                    ForEach(shown.filter { $0.station == station }, id: \.self) { scope in
                        Toggle(scope.account, isOn: Binding(get: { !hidden.contains(scope) }, set: { if $0 { hidden.remove(scope) } else { hidden.insert(scope) } }))
                    }
                }
            }
        }
        .wavePage()
        .overlay { if reply == nil, problem.isEmpty { ProgressView() } }
        .disabled(busy)
        .searchable(text: $query, prompt: "Station or account")
        .navigationTitle("Accounts shown in QA").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(busy || reply == nil) }
        }
        .task {
            do {
                let latest = try await API.shared.load("/has-pbb-api/dashboard/qa-accounts")
                reply = latest
                hidden = Set(PermissionDraft.scopes(latest.hidden))
            } catch { if !Task.isCancelled { problem = error.localizedDescription } }
        }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            _ = try await API.shared.load("/has-pbb-api/dashboard/qa-accounts", body: ["revision": reply?.revision.int ?? 0, "hidden": options.filter { hidden.contains($0) }.map { ["station": $0.station, "account": $0.account] }])
            dismiss()
            await saved()
        } catch { problem = error.localizedDescription }
    }
}

/// QA's list of every configured flight, by station, with the public timetable update.
struct FlightScheduleView: View {
    @State private var reply: JSON?
    @State private var station = ""
    @State private var account = ""
    @State private var query = ""
    @State private var problem = ""
    @State private var progress = ""
    @State private var updating = false

    private var canUpdate: Bool { !station.isEmpty && reply?.refreshAccounts.list.contains { $0.station.text == station && (account.isEmpty || $0.account.text == account) } == true }

    var body: some View {
        let accounts = Array(Set((reply?.flights.list ?? []).filter { $0.station.text == station }.map(\.account.text))).sorted()
        let flights = (reply?.flights.list ?? []).filter { (station.isEmpty || $0.station.text == station) && (account.isEmpty || $0.account.text == account) && (query.isEmpty || JSON.joined($0.station, $0.account, $0.flightNo, by: " ").localizedCaseInsensitiveContains(query)) }
        let groups = Dictionary(grouping: flights) { JSON.joined($0.station, $0.account) }
        List {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            if !station.isEmpty {
                Section {
                    Picker("Account", selection: $account) { Text("All accounts").tag(""); ForEach(accounts, id: \.self) { Text($0).tag($0) } }.disabled(updating)
                    if canUpdate { Button { Task { await update() } } label: { HStack { Text(updating ? "Updating…" : "Update A/C · STA / STD"); if updating { Spacer(); ProgressView() } } }.disabled(updating) }
                } footer: { Text(progress) }
            }
            ForEach(groups.keys.sorted(), id: \.self) { key in
                Section(key) { ForEach(Array((groups[key] ?? []).enumerated()), id: \.offset) { _, flight in FlightLine(flight: flight) } }
            }
            let empty = (reply?.unconfigured.list ?? []).filter { station.isEmpty || $0.station.text == station }
            if !empty.isEmpty, query.isEmpty { Section("No flights configured") { Text(empty.map { JSON.joined($0.station, $0.account) }.joined(separator: ", ")).font(.footnote).foregroundColor(.muted) } }
        }
        .wavePage()
        .overlay { if reply == nil, problem.isEmpty { ProgressView() } }
        .searchable(text: $query, prompt: "Flight or account")
        .navigationTitle("Flight Schedule")
        .toolbar {
            Menu(station.isEmpty ? "All stations" : station) {
                Button("All stations") { choose("") }
                ForEach(reply?.stations.list.map(\.text) ?? [], id: \.self) { name in Button(name) { choose(name) } }
            }
            .disabled(updating)
        }
        .modifier(PagePermissionButton(title: "Flight Schedule permissions", path: "/has-pbb-api/dashboard/qa-flight-schedule-permissions"))
        .refreshable { await load() }
        .task { await load() }
    }

    private func choose(_ name: String) {
        station = name
        account = ""
        progress = ""
    }

    /// Looks up aircraft and times in public timetables; the server does the work and reports how far it is.
    private func update() async {
        updating = true
        defer { updating = false }
        let place = account.isEmpty ? station : station + " / " + account, path = "/has-pbb-api/dashboard/qa-flight-schedule/refresh"
        var query = URLComponents()
        query.queryItems = [URLQueryItem(name: "station", value: station), URLQueryItem(name: "account", value: account)]
        progress = "Checking public flight schedules…"
        do {
            var job = try await API.shared.load(path, body: ["station": station, "account": account])
            while job.state.text == "running" {
                progress = "Checking \(place): \(job.completed.int) / \(job.total.int)"
                try await Task.sleep(nanoseconds: 1_500_000_000)
                job = try await API.shared.load(path + "/" + job.id + "?" + (query.percentEncodedQuery ?? ""))
            }
            guard job.state.text == "complete" else { throw APIError(message: job.error.text.isEmpty ? "Update could not be saved." : job.error.text) }
            progress = "\(place) · Updated \(job.updated.int); unchanged \(job.unchanged.int); unavailable \(job.failed.int); skipped \(job.conflicts.int). Source: FlightStats."
            await load()
        } catch { if !Task.isCancelled { progress = error.localizedDescription } }
    }

    private func load() async {
        do { reply = try await API.shared.load("/has-pbb-api/dashboard/qa-flight-schedule"); problem = "" }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}
