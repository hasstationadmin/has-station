import SwiftUI

/// People & Access: login accounts, their sign-in problems, new accounts and scheduled reminders.
/// The server decides who may open each part; a page the server refuses says so.
struct AdminView: View {
    @State private var reply: JSON?
    @State private var problem = ""
    @State private var query = ""
    @State private var station = ""

    private var owner: Bool { reply?.showAudit.bool == true }

    var body: some View {
        let accounts = reply?.accounts.list ?? []
        let words = query.lowercased().split(separator: " ")
        let shown = accounts.filter { row in
            let text = JSON.joined(row.name, row.email, row.position, row.station, row.account, by: " ").lowercased()
            return (station.isEmpty || row.station.text == station) && words.allSatisfy { text.contains($0) }
        }
        List {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            if owner {
                Section {
                    NavigationLink { PendingView() } label: { Label("Create account & pending accounts", systemImage: "person.badge.plus") }
                    NavigationLink { RemindersView() } label: { Label("Scheduled reminders", systemImage: "bell.badge") }
                }
            }
            if reply != nil {
                Section("\(shown.count) account\(shown.count == 1 ? "" : "s")") {
                    ForEach(Array(shown.enumerated()), id: \.offset) { _, row in
                        NavigationLink { AccountDetail(account: row) } label: { line(row) }
                    }
                }
            }
        }
        .overlay { if reply == nil, problem.isEmpty { ProgressView() } }
        .searchable(text: $query, prompt: "Name, email, title or account")
        .navigationTitle("Admin")
        .toolbar {
            Menu(station.isEmpty ? "All stations" : station) {
                Button("All stations") { station = "" }
                ForEach(Array(Set(accounts.map(\.station.text))).sorted(), id: \.self) { name in Button(name) { station = name } }
            }
        }
        .refreshable { await load() }
        .task { if reply == nil { await load() } }
    }

    private func line(_ row: JSON) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(row.name.text).font(.headline).foregroundColor(.navy)
                Spacer()
                if row.disabled.bool { StateBadge(text: "Disabled") }
            }
            Text(JSON.joined(row.position, row.station, row.account, by: " · ")).font(.subheadline).foregroundColor(.muted)
            if !row.email.text.isEmpty { Text(row.email.text).font(.footnote).foregroundColor(.muted) }
        }
    }

    private func load() async {
        do { reply = try await API.shared.load("/admin-accounts-api?summary=1"); problem = "" }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

// MARK: - One account

private struct AccountDetail: View {
    @EnvironmentObject private var session: Session
    var account: JSON
    @State private var support = JSON()
    @State private var problem = ""
    @State private var message = ""
    @State private var busy = false
    @State private var needsPasskey = false
    @State private var askReset = false
    @State private var authorization: JSON?

    private var id: String { account.employeeId.text }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 14) {
                    Text(account.name.text).font(.title3.bold()).foregroundColor(.navy)
                    Facts(rows: facts)
                }
                .card()
                if support.exists { supportCard }
                if !problem.isEmpty { Notice(text: problem, error: true) }
                if needsPasskey { Button("Verify with Face ID again") { Task { await perform { try await session.confirmPasskey(); needsPasskey = false } } }.buttonStyle(FilledButton()) }
                if !message.isEmpty { Notice(text: message) }
                if !support.history.list.isEmpty { history }
            }
            .disabled(busy)
            .padding(16)
        }
        .background(PageBackground())
        .navigationTitle("Account").navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
        .confirmationDialog("Send a password reset email to \(support.email.text)?", isPresented: $askReset, titleVisibility: .visible) {
            Button("Send email") { Task { await perform { let reply = try await API.shared.load("/employee-security-api/password-reset/" + id, body: [:]); message = "Password reset email sent to \(reply.email.text)." } } }
        }
        .sheet(isPresented: Binding(get: { authorization != nil }, set: { if !$0 { authorization = nil } })) {
            NavigationStack { PasskeyResetForm(employee: id, state: authorization ?? JSON()) { message = "Passkey setup authorized. Ask the employee to sign in with email and password and create a new passkey."; await load() } }
        }
    }

    private var facts: [(String, String)] {
        var rows = [("Title", account.position.text), ("Main account", JSON.joined(account.station, account.account)), ("Other accounts", account.additionalAccounts.list.map { JSON.joined($0.station, $0.account) }.joined(separator: ", ")), ("Login email", account.email.text)]
        if account.showAudit.bool {
            rows += [("Status", account.disabled.bool ? "Disabled" : "Enabled"), ("Password set", account.passwordSet.bool ? "Yes" : "No"), ("Email", account.emailVerified.bool ? "Verified" : "Unverified"), ("Passkeys", "\(account.passkeyCount.int)"),
                     ("Last sign-in", account.lastHasLogin.pacificTime), ("Created", account.createdAt.pacificTime), ("Requested by", account.requestedBy.text), ("PBB checklists", "\(account.pbbChecklistCount.int)")]
        }
        return rows
    }

    private var supportCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Login support").font(.headline).foregroundColor(.navy)
            if support.issues.list.isEmpty { Text("No account block was found in the available records.").font(.subheadline).foregroundColor(.muted) }
            ForEach(Array(support.issues.list.enumerated()), id: \.offset) { _, issue in
                VStack(alignment: .leading, spacing: 3) {
                    Text(issue.problem.text).font(.subheadline.bold()).foregroundColor(.navy)
                    Text(issue.solution.text).font(.footnote).foregroundColor(.muted)
                }
            }
            if support.canResendWelcome.bool, support.emailVerified.exists, !support.emailVerified.bool {
                action("Resend welcome email") { await perform { let reply = try await API.shared.load("/employee-security-api/welcome-resend/" + id, body: [:]); message = "Welcome email sent to \(reply.email.text)." } }
            }
            if support.canResetPassword.bool { action("Send password reset email") { askReset = true } }
            if support.canResetPasskey.bool {
                action(support.credentialCount.int > 0 ? "Reset passkey / authorize setup" : "Authorize passkey setup") { await perform { authorization = try await API.shared.load("/employee-admin-api/organization/passkey-authorization/" + id) } }
            }
        }
        .card()
    }

    private func action(_ title: String, _ work: @escaping () async -> Void) -> some View {
        Button { Task { await work() } } label: { Text(title).frame(maxWidth: .infinity) }.buttonStyle(OutlineButton())
    }

    private var history: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Login and operation history").font(.headline).foregroundColor(.navy)
            ForEach(Array(support.history.list.prefix(40).enumerated()), id: \.offset) { _, event in
                VStack(alignment: .leading, spacing: 2) {
                    Text(event.action.text.replacingOccurrences(of: "_", with: " ").capitalized).font(.subheadline).foregroundColor(.navy)
                    Text([when(event.at), event.actor.text].filter { !$0.isEmpty }.joined(separator: " · ")).font(.footnote).foregroundColor(.muted)
                }
            }
        }
        .card()
    }

    private func when(_ value: JSON) -> String {
        value.raw is NSNumber ? JSON(ISO8601DateFormatter().string(from: Date(timeIntervalSince1970: Double(value.int) / 1000))).pacificTime : value.pacificTime
    }

    private func load() async {
        guard account.showAudit.bool, !id.isEmpty else { return }
        do { support = try await API.shared.load("/employee-security-api/login-support/" + id) }
        catch let error as APIError where error.status == 403 {}
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func perform(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        message = ""
        do { try await work() }
        catch let error as APIError {
            needsPasskey = ["PASSKEY_REAUTH_REQUIRED", "REAUTH_REQUIRED", "PASSKEY_REQUIRED"].contains(error.code)
            problem = error.message
        } catch { problem = error.localizedDescription }
    }
}

private struct PasskeyResetForm: View {
    @Environment(\.dismiss) private var dismiss
    var employee: String
    var state: JSON
    var done: () async -> Void
    @State private var verified = false
    @State private var revoke = false
    @State private var email = ""
    @State private var reason = ""
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        let replacing = state.credentialCount.int > 0
        Form {
            Section {
                Toggle("I independently verified this employee’s identity", isOn: $verified)
                TextField("How was the identity verified?", text: $reason, axis: .vertical)
                if replacing { Toggle("Revoke existing passkeys and sessions", isOn: $revoke) }
            } footer: {
                Text(replacing ? "This revokes existing passkeys and sessions, and opens 7 days for replacement setup. The employee password stays the same." : "This opens 7 days for passkey setup. The employee must sign in with email and password.")
            }
            Section("Type the login email: \(state.email.text)") { TextField("Login email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled() }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .disabled(busy)
        .navigationTitle("Authorize passkey").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Authorize") { Task { await save() } }.disabled(busy || !verified || email.isEmpty || reason.count < 10 || replacing && !revoke) }
        }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        do {
            _ = try await API.shared.load("/employee-admin-api/organization/passkey-authorization/" + employee, body: ["version": state.version.text, "identityVerified": verified, "revokeExisting": revoke, "confirmation": email, "reason": reason.trimmingCharacters(in: .whitespacesAndNewlines)])
            await done()
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

// MARK: - New and pending accounts

struct PendingView: View {
    @State private var reply: JSON?
    @State private var problem = ""
    @State private var creating = false

    var body: some View {
        List {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            if let reply {
                Button { creating = true } label: { Label("Create account", systemImage: "person.badge.plus") }
                Section("Waiting for assignment") {
                    if reply.pending.list.isEmpty { Text("No accounts are waiting for assignment.").foregroundColor(.muted) }
                    ForEach(Array(reply.pending.list.enumerated()), id: \.offset) { _, user in
                        NavigationLink { AccountForm(data: reply, user: user) { await load() } } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(user.email.text).foregroundColor(.navy)
                                Text(JSON.joined(user.displayName, JSON(user.createdAt.pacificTime), by: " · ")).font(.footnote).foregroundColor(.muted)
                            }
                        }
                    }
                }
            }
        }
        .overlay { if reply == nil, problem.isEmpty { ProgressView() } }
        .navigationTitle("Accounts").navigationBarTitleDisplayMode(.inline)
        .refreshable { await load(refresh: true) }
        .task { await load() }
        .sheet(isPresented: $creating) { NavigationStack { AccountForm(data: reply ?? JSON(), user: nil) { await load() }.toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { creating = false } } } } }
    }

    private func load(refresh: Bool = false) async {
        do { reply = try await API.shared.load("/employee-admin-api/pending" + (refresh ? "?refresh=1" : "")); problem = "" }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

/// Creates a login (user is nil) or links a waiting login to an employee profile.
private struct AccountForm: View {
    @Environment(\.dismiss) private var dismiss
    var data: JSON
    var user: JSON?
    var saved: () async -> Void
    /// Kept for the whole form, so trying again never creates a second account.
    @State private var operation = UUID().uuidString.lowercased()
    @State private var email = ""
    @State private var name = ""
    @State private var employee = ""
    @State private var position = "Agent"
    @State private var scope: Workspace?
    @State private var manager = ""
    @State private var managers: [JSON]?
    @State private var problem = ""
    @State private var busy = false
    @State private var ready = false

    var body: some View {
        let accounts = data.accounts.list.map { Workspace(station: $0.station.text, account: $0.account.text) }
        Form {
            Section {
                if let user { LabeledContent("Login", value: user.email.text) }
                else { TextField("Email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled() }
                NavigationLink {
                    PersonPicker(title: "Employee", people: data.employees.list) { choose($0) }
                } label: { LabeledContent("Employee profile", value: data.employees.list.first { $0.id == employee }?.name.text ?? "Create new") }
                if !employee.isEmpty { Button("Create a new profile instead") { employee = "" } }
            }
            Section {
                TextField("Full name", text: $name)
                Picker("Title", selection: $position) { ForEach(data.positions.list.map(\.text), id: \.self) { Text($0).tag($0) } }.pickerStyle(.navigationLink)
                Picker("Main account", selection: $scope) {
                    Text("Choose").tag(Workspace?.none)
                    ForEach(accounts, id: \.self) { Text($0.label).tag(Workspace?.some($0)) }
                }
                .pickerStyle(.navigationLink)
                if let managers {
                    Picker("Reports to", selection: $manager) {
                        Text("Not assigned").tag("")
                        ForEach(managers) { Text(JSON.joined($0.position, $0.name, by: " · ")).tag($0.id) }
                    }
                    .pickerStyle(.navigationLink)
                } else if scope != nil { ProgressView() }
            } footer: { if user == nil { Text("A welcome email is sent. The employee verifies the email and sets a password.") } }
            Button(user == nil ? "Create account & send welcome email" : "Assign account") { Task { await save() } }.disabled(busy || scope == nil || managers == nil)
            if busy { ProgressView() }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .disabled(busy)
        .navigationTitle(user == nil ? "Create account" : "Assign account").navigationBarTitleDisplayMode(.inline)
        .onAppear {
            guard !ready else { return }
            ready = true
            name = user?.displayName.text ?? ""
            if let match = data.employees.list.first(where: { !$0.id.isEmpty && $0.id == user?.suggestedEmployeeId.text }) { choose(match) }
        }
        .task(id: "\(scope?.label ?? "")|\(position)|\(employee)") { await loadManagers() }
    }

    private func choose(_ person: JSON) {
        employee = person.id
        name = person.name.text
        position = person.position.text
        let own = Workspace(station: person.station.text, account: person.account.text)
        scope = data.accounts.list.contains { $0.station.text == own.station && $0.account.text == own.account } ? own : nil
    }

    private func loadManagers() async {
        managers = nil
        guard let scope else { return }
        var query = URLComponents()
        query.queryItems = ["station": scope.station, "account": scope.account, "employeeId": employee, "position": position].map { URLQueryItem(name: $0.key, value: $0.value) }
        do {
            let reply = try await API.shared.load("/employee-admin-api/pending/managers?" + (query.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B"))
            guard !Task.isCancelled else { return }
            manager = reply.managers.list.contains { $0.id == reply.defaultReportsTo.text } ? reply.defaultReportsTo.text : ""
            managers = reply.managers.list
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func save() async {
        guard let scope else { return }
        busy = true
        defer { busy = false }
        problem = ""
        var body: [String: Any] = ["revision": data.revision.int, "name": name.trimmingCharacters(in: .whitespaces), "position": position, "station": scope.station, "account": scope.account, "reportsTo": manager]
        if !employee.isEmpty { body["employeeId"] = employee }
        if let user { body["uid"] = user.uid.text } else { body["operationId"] = operation; body["email"] = email.trimmingCharacters(in: .whitespaces) }
        do {
            _ = try await API.shared.load("/employee-admin-api/pending/" + (user == nil ? "create" : "assign"), body: body)
            await saved()
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

// MARK: - Reminders

struct RemindersView: View {
    @State private var context: JSON?
    @State private var reply: JSON?
    @State private var scope: Workspace?
    @State private var problem = ""
    @State private var editing: JSON?

    private var query: String { scope.map { "type=account&station=\($0.station)&account=\($0.account)" } ?? "type=company" }
    private var scopeFields: [String: Any] { scope.map { ["type": "account", "station": $0.station, "account": $0.account] } ?? ["type": "company"] }

    var body: some View {
        List {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            if let context {
                Picker("For", selection: $scope) {
                    if context.access.mode.text != "account" { Text("Company wide").tag(Workspace?.none) }
                    ForEach(context.accounts.list.map { Workspace(station: $0.station.text, account: $0.account.text) }, id: \.self) { Text($0.label).tag(Workspace?.some($0)) }
                }
                .pickerStyle(.navigationLink)
            }
            if let reply {
                Button { editing = JSON([String: Any]()) } label: { Label("New reminder", systemImage: "plus") }
                if reply.reminders.list.isEmpty { Text("No reminders here.").foregroundColor(.muted) }
                ForEach(reply.reminders.list) { reminder in
                    HStack {
                        Button { editing = reminder } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(reminder.title.text).foregroundColor(.navy)
                                Text(JSON.joined(JSON(reminder.schedule.frequency.text.capitalized), reminder.schedule.time, by: " · ") + (reminder.nextAt.exists ? " · Next \(reminder.nextAt.pacificTime)" : "")).font(.footnote).foregroundColor(.muted)
                            }
                        }
                        Spacer()
                        Toggle("On", isOn: Binding(get: { reminder.enabled.bool }, set: { on in Task { await send(reminder, "/toggle", ["enabled": on]) } })).labelsHidden()
                    }
                    .swipeActions { Button("Delete", role: .destructive) { Task { await send(reminder, "/delete", [:]) } } }
                }
            }
        }
        .buttonStyle(.borderless)
        .overlay { if reply == nil, problem.isEmpty { ProgressView() } }
        .navigationTitle("Reminders").navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: scope) { await load() }
        .sheet(isPresented: Binding(get: { editing != nil }, set: { if !$0 { editing = nil } })) { NavigationStack { ReminderForm(reminder: editing ?? JSON(), scope: scopeFields) { await load() } } }
    }

    private func load() async {
        do {
            if context == nil { context = try await API.shared.load("/notification-admin-api/context") }
            reply = try await API.shared.load("/notification-admin-api?" + query)
            problem = ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func send(_ reminder: JSON, _ path: String, _ fields: [String: Any]) async {
        do { _ = try await API.shared.load("/notification-admin-api/reminders/" + reminder.id + path, body: fields.merging(["revision": reminder.revision.int]) { $1 }); await load() }
        catch { problem = error.localizedDescription }
    }
}

private struct ReminderForm: View {
    @Environment(\.dismiss) private var dismiss
    var reminder: JSON
    var scope: [String: Any]
    var saved: () async -> Void
    @State private var title = ""
    @State private var text = ""
    @State private var frequency = "weekly"
    @State private var time = Calendar.current.date(bySettingHour: 9, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var date = Date()
    @State private var weekdays: Set<Int> = [1]
    @State private var day = 1
    @State private var problem = ""
    @State private var busy = false
    @State private var ready = false

    private static func format(_ pattern: String) -> DateFormatter {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = pattern
        return format
    }

    var body: some View {
        Form {
            Section {
                TextField("Title", text: $title)
                TextField("Message", text: $text, axis: .vertical).lineLimit(2...8)
            }
            Section {
                Picker("Repeats", selection: $frequency) { ForEach(["once", "daily", "weekly", "monthly"], id: \.self) { Text($0.capitalized).tag($0) } }
                if frequency == "once" { DatePicker("Date", selection: $date, displayedComponents: .date) }
                if frequency == "weekly" {
                    ForEach(0..<7, id: \.self) { number in
                        Toggle(Calendar.current.weekdaySymbols[number], isOn: Binding(get: { weekdays.contains(number) }, set: { if $0 { weekdays.insert(number) } else { weekdays.remove(number) } }))
                    }
                }
                if frequency == "monthly" { Stepper("Day \(day)", value: $day, in: 1...31) }
                DatePicker("Time", selection: $time, displayedComponents: .hourAndMinute)
            } footer: { Text("Times are in \(zone).") }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .disabled(busy)
        .navigationTitle(reminder.id.isEmpty ? "New reminder" : "Edit reminder").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(busy || title.isEmpty || text.isEmpty) }
        }
        .onAppear(perform: fill)
    }

    private var zone: String { reminder.schedule.timeZone.text.isEmpty ? "America/Los_Angeles" : reminder.schedule.timeZone.text }

    private func fill() {
        guard !ready else { return }
        ready = true
        guard !reminder.id.isEmpty else { return }
        let schedule = reminder.schedule
        title = reminder.title.text
        text = reminder["body"].text
        frequency = schedule.frequency.text
        time = Self.format("HH:mm").date(from: schedule.time.text) ?? time
        date = Self.format("yyyy-MM-dd").date(from: schedule.date.text) ?? date
        if !schedule.weekdays.list.isEmpty { weekdays = Set(schedule.weekdays.list.map(\.int)) }
        if schedule.day.int > 0 { day = schedule.day.int }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        problem = ""
        var schedule: [String: Any] = ["frequency": frequency, "time": Self.format("HH:mm").string(from: time), "timeZone": zone]
        if frequency == "once" { schedule["date"] = Self.format("yyyy-MM-dd").string(from: date) }
        if frequency == "weekly" { schedule["weekdays"] = weekdays.sorted() }
        if frequency == "monthly" { schedule["day"] = day }
        var body: [String: Any] = ["scope": scope, "title": title, "body": text, "schedule": schedule, "positions": reminder.positions.list.map(\.text),
                                   "category": reminder.category.text.isEmpty ? "custom" : reminder.category.text, "enabled": reminder.id.isEmpty ? true : reminder.enabled.bool]
        if !reminder.id.isEmpty { body["id"] = reminder.id; body["revision"] = reminder.revision.int }
        do {
            _ = try await API.shared.load("/notification-admin-api/reminders", body: body)
            await saved()
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}
