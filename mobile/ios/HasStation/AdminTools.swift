import SwiftUI

/// Single Login: this employee signs in with email and password only. The owner may also set that password.
struct SingleLoginCard: View {
    @EnvironmentObject private var session: Session
    var employee: String
    var name: String
    @State private var setting = JSON()
    @State private var visible = false
    @State private var switching = false
    @State private var changing = false
    @State private var password = ""
    @State private var message = ""
    @State private var problem = ""
    @State private var needsPasskey = false
    @State private var busy = false

    private var on: Bool { setting.enabled.bool }
    private var saved: JSON { setting.password }

    var body: some View {
        Group {
            if setting.exists {
                VStack(alignment: .leading, spacing: 14) {
                    Toggle("Single Login", isOn: Binding(get: { on }, set: { _ in switching = true })).font(.headline).foregroundColor(.navy)
                    Text(on ? "Signs in with email and password only, no passkey." : "Off. A passkey or an emailed code is required.").font(.footnote).foregroundColor(.muted)
                    if saved.status.text == "set" {
                        HStack {
                            Text(visible ? saved.value.text : "••••••••").font(.body.monospaced()).foregroundColor(.navy)
                            Spacer()
                            Button(visible ? "Hide" : "Show") { visible.toggle() }
                            Button("Copy") {
                                // Kept off other devices, and gone after a minute.
                                UIPasteboard.general.setItems([["public.utf8-plain-text": saved.value.text]], options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(60)])
                                message = "Copied for one minute."
                            }
                        }
                        .font(.subheadline)
                    }
                    Text(note).font(.footnote).foregroundColor(.muted)
                    Button { changing = true } label: { Text(saved.status.text == "set" ? "Change password" : "Set password").frame(maxWidth: .infinity) }.buttonStyle(OutlineButton())
                    if !problem.isEmpty { Notice(text: problem, error: true) }
                    if needsPasskey { Button("Verify with Face ID again") { Task { await perform { try await session.confirmPasskey(); needsPasskey = false } } }.buttonStyle(FilledButton()) }
                    if !message.isEmpty { Notice(text: message) }
                }
                .disabled(busy)
                .card()
            }
        }
        .task { await load() }
        .confirmationDialog(on ? "Turn off Single Login for \(name)? They will need their passkey again." : "Turn on Single Login for \(name)? They will sign in with email and password only, without a passkey.", isPresented: $switching, titleVisibility: .visible) {
            Button(on ? "Turn off" : "Turn on") {
                Task {
                    await perform {
                        let reply = try await API.shared.load("/employee-security-api/single-login/" + employee, body: ["enabled": !on])
                        await load()
                        message = reply.enabled.bool ? "Single Login is on for \(reply.email.text)." : "Single Login is off. A passkey is required again."
                    }
                }
            }
        }
        .alert("New password for \(name)", isPresented: $changing) {
            SecureField("8 to 128 characters", text: $password)
            Button("Save") { Task { await savePassword() } }
            Button("Cancel", role: .cancel) { password = "" }
        } message: { Text("Their old password stops working.") }
    }

    private var note: String {
        let time = saved.setAt.raw is NSNumber ? Date(timeIntervalSince1970: Double(saved.setAt.int) / 1000).formatted(date: .abbreviated, time: .shortened) : ""
        switch saved.status.text {
        case "set": return "Set \(time)" + (saved.setBy.text.isEmpty ? "" : " by " + saved.setBy.text)
        case "replaced": return "The employee changed it after \(time). Set a new one to see it here."
        case "unavailable": return "The saved password cannot be read. Set a new one."
        default: return "A password the employee chose cannot be shown. Set one here to see it."
        }
    }

    private func load() async { setting = (try? await API.shared.load("/employee-security-api/capabilities/" + employee))?.singleLogin ?? setting }

    private func savePassword() async {
        let entered = password
        password = ""
        guard (8...128).contains(entered.count) else { problem = "Use 8 to 128 characters."; return }
        await perform {
            let reply = try await API.shared.load("/employee-security-api/single-login-password/" + employee, body: ["password": entered])
            await load()
            message = "Password changed for \(reply.email.text)."
        }
    }

    private func perform(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        message = ""
        do { try await work() } catch {
            if let code = (error as? APIError)?.code { needsPasskey = ["PASSKEY_REAUTH_REQUIRED", "REAUTH_REQUIRED", "PASSKEY_REQUIRED"].contains(code) }
            problem = error.localizedDescription
        }
    }
}

/// The counts of the website's Statistics view (admin-audit.js). A person in several stations counts in each.
enum AccountStatistics {
    static func scopes(_ row: JSON) -> [JSON] { [row] + row.additionalAccounts.list }
    static func stations(_ row: JSON) -> [String] { Array(Set(scopes(row).map(\.station.text))).filter { !$0.isEmpty } }

    static let today: String = {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone(identifier: "America/Los_Angeles")
        format.dateFormat = "yyyy-MM-dd"
        return format.string(from: Date())
    }()
    static func licenses(_ row: JSON) -> [JSON] { row.pbbLicenses.list.filter { !$0.id.isEmpty && $0.expiry.text >= today }.sorted { $0.expiry.text < $1.expiry.text } }

    static func verified(_ row: JSON) -> Bool { !row.missingAccount.bool && row.lastHasLogin.exists && row.emailVerified.bool }
    static func active(_ row: JSON) -> Bool {
        let seen = [row.lastHasLogin, row.lastFirebaseSignIn].compactMap { ServerDate.parse($0.text) }.max() ?? .distantPast
        return verified(row) && !row.disabled.bool && seen >= Date().addingTimeInterval(-30 * 86_400)
    }
    static func checklist(_ row: JSON) -> Bool { !row.missingAccount.bool && row.pbbChecklistCount.int > 0 }
    static func driver(_ row: JSON) -> Bool { !row.missingAccount.bool && !licenses(row).isEmpty }
}

struct StatisticsView: View {
    var rows: [JSON]
    @State private var station = ""

    private struct Metric { var title: String; var text: String; var color: Color; var test: (JSON) -> Bool }
    private static let metrics = [
        Metric(title: "Register finished", text: "First sign-in completed and email verified", color: Color(hex: 0x258BE8), test: AccountStatistics.verified),
        Metric(title: "Active users", text: "Registered and signed in within 30 days", color: Color(hex: 0x2FB67C), test: AccountStatistics.active),
        Metric(title: "Completed PBB checklist", text: "At least once, as Driver or Spotter", color: Color(hex: 0x6554FF), test: AccountStatistics.checklist),
        Metric(title: "Valid PBB drivers", text: "PBB license not expired", color: Color(hex: 0xF5A524), test: AccountStatistics.driver)
    ]

    var body: some View {
        let people = rows.filter { !$0.missingAccount.bool && (station.isEmpty || AccountStatistics.stations($0).contains(station)) }
        let parts = groups(people)
        List {
            Section { LabeledContent("Total users", value: "\(people.count)").font(.headline) } footer: { Text(station.isEmpty ? "All login accounts. HQ and Unassigned are not shown below. Choose a station at the top to see its accounts." : "Users in more than one account are counted in each.") }
            ForEach(Self.metrics.indices, id: \.self) { index in
                let metric = Self.metrics[index], done = people.filter(metric.test).count
                Section {
                    bar(metric.title, done, people.count, metric.color).font(.headline)
                    DisclosureGroup(station.isEmpty ? "By station" : "By account") {
                        ForEach(parts, id: \.name) { group in bar(group.name, group.rows.filter(metric.test).count, group.rows.count, metric.color).font(.subheadline) }
                    }
                    if index == 3 { NavigationLink("Drivers and expiry dates") { DriversView(rows: people.filter(metric.test)) } }
                } footer: { Text(metric.text) }
            }
        }
        .wavePage()
        .navigationTitle("Statistics").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            Menu(station.isEmpty ? "All stations" : station) {
                Button("All stations") { station = "" }
                ForEach(Array(Set(rows.flatMap(AccountStatistics.stations))).filter(Self.shown).sorted(), id: \.self) { name in Button(name) { station = name } }
            }
        }
    }

    private static func shown(_ name: String) -> Bool { !["HQ", "UNASSIGNED"].contains(name.uppercased()) }

    private func groups(_ people: [JSON]) -> [(name: String, rows: [JSON])] {
        var found: [String: [JSON]] = [:]
        for row in people {
            let names = station.isEmpty ? AccountStatistics.stations(row).filter(Self.shown) : Array(Set(AccountStatistics.scopes(row).filter { $0.station.text == station }.map(\.account.text))).filter { !$0.isEmpty }
            for name in names { found[name, default: []].append(row) }
        }
        return found.map { (name: $0.key, rows: $0.value) }.sorted { $0.rows.count != $1.rows.count ? $0.rows.count > $1.rows.count : $0.name < $1.name }
    }

    private func bar(_ title: String, _ done: Int, _ total: Int, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(title).foregroundColor(.navy)
                Spacer()
                Text("\(done) / \(total) · " + (total > 0 ? "\(Int((Double(done) / Double(total) * 100).rounded()))%" : "—")).foregroundColor(.muted).monospacedDigit()
            }
            ProgressView(value: Double(done), total: Double(max(total, 1))).tint(color)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct DriversView: View {
    var rows: [JSON]

    var body: some View {
        let people = rows.sorted { (AccountStatistics.licenses($0).last?.expiry.text ?? "") < (AccountStatistics.licenses($1).last?.expiry.text ?? "") }
        List(Array(people.enumerated()), id: \.offset) { _, row in
            VStack(alignment: .leading, spacing: 3) {
                Text(row.name.text).font(.headline).foregroundColor(.navy)
                Text(JSON.joined(row.position, row.station, row.account, by: " · ")).font(.footnote).foregroundColor(.muted)
                ForEach(Array(AccountStatistics.licenses(row).enumerated()), id: \.offset) { _, license in
                    let days = daysLeft(license.expiry.text)
                    Text(JSON.joined(license.terminal, JSON(license.id), license.expiry, by: " · ") + (days == 0 ? " · expires today" : " · \(days) days left")).font(.footnote).foregroundColor(days <= 30 ? .amber : .navy)
                }
            }
        }
        .wavePage()
        .navigationTitle("Valid PBB drivers").navigationBarTitleDisplayMode(.inline)
    }

    private func daysLeft(_ day: String) -> Int {
        guard let end = ServerDate.parse(day + "T00:00:00Z"), let start = ServerDate.parse(AccountStatistics.today + "T00:00:00Z") else { return 0 }
        return Int((end.timeIntervalSince(start) / 86_400).rounded())
    }
}
