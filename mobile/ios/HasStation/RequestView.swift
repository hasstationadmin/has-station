import SwiftUI

/// The two request types has-station.com offers.
enum RequestKind: String {
    case access = "new-access", recovery = "account-recovery"
    var title: String { self == .access ? "Request New Access" : "Account Recovery Request" }
    var api: String { "/\(rawValue)-api" }
}

struct RequestEntry: Identifiable {
    var kind: RequestKind
    var record: JSON
    var id: String { kind.rawValue + ":" + record.id }

    var scope: String {
        let source = kind == .access ? record.fields : record.employee
        let text = JSON.joined(source.station, source.account)
        return text.isEmpty ? "Account unavailable" : text.uppercased()
    }
    var state: String {
        if record.closure.exists { return "Case closed" }
        if record.needsRevision.bool { return "Needs revision" }
        let status = record.status.text
        return ["pending": "Pending", "approved": "Approved", "completed": "Completed", "rejected": "Rejected", "draft": "Draft"][status] ?? status
    }
    var changed: String { JSON.first(record.updatedAt, record.submittedAt, record.createdAt) }
    func approved(by employee: String) -> Bool {
        let earlier = record.history.list.flatMap { $0.approvals.list }
        return (record.approvals.list + earlier).contains { $0.employeeId.text == employee && $0.action.text == "approve" }
    }
    func matches(_ query: String) -> Bool {
        let words = query.lowercased().split(separator: " ")
        let text = [kind.title, scope, state, record.employee.name.text, record.employee.nickname.text, record.fields.name.text, record.fields.email.text, record.fields.eid.text, record.reference.text].joined(separator: " ").lowercased()
        return words.allSatisfy { text.contains($0) }
    }
}

@MainActor
final class RequestStore: ObservableObject {
    @Published var entries: [RequestEntry] = []
    @Published var access = JSON()
    @Published var problem = ""
    @Published var loaded = false
    var me: String { access.employee.id }
    var canCreate: Bool { access.canCreate.bool }

    func load() async {
        async let first = reply(.access)
        async let second = reply(.recovery)
        let results = await [first, second]
        guard !Task.isCancelled else { return }
        access = results[0].json
        entries = zip([RequestKind.access, .recovery], results).flatMap { kind, reply in reply.json.requests.list.map { RequestEntry(kind: kind, record: $0) } }.sorted { $0.changed > $1.changed }
        let failed = zip([RequestKind.access, .recovery], results).filter { !$1.error.isEmpty }.map { "\($0.title): \($1.error)" }
        problem = failed.joined(separator: "\n")
        loaded = true
    }

    private func reply(_ kind: RequestKind) async -> (json: JSON, error: String) {
        do { return (try await API.shared.load(kind.api), "") }
        catch let error as APIError where error.status == 403 { return (JSON(), "") }
        catch { return (JSON(), error.localizedDescription) }
    }
}

struct RequestView: View {
    private enum Box: String, CaseIterable { case pending = "To review", mine = "Mine", approved = "Approved", all = "All" }
    @EnvironmentObject private var session: Session
    @StateObject private var store = RequestStore()
    @State private var box = Box.pending
    @State private var query = ""
    @State private var creating = false

    private func entries(_ box: Box) -> [RequestEntry] {
        store.entries.filter { entry in
            switch box {
            case .pending: return entry.record.canReview.bool
            case .mine: return entry.record.employee.id == store.me && !store.me.isEmpty
            case .approved: return entry.approved(by: store.me)
            case .all: return true
            }
        }
    }

    var body: some View {
        let boxes = store.access.canManageRequests.bool ? Box.allCases : Box.allCases.filter { $0 != .all }
        let shown = entries(box).filter { query.isEmpty || $0.matches(query) }
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 14) {
                Picker("Requests", selection: $box) { ForEach(boxes, id: \.self) { Text("\($0.rawValue) \(entries($0).count)").tag($0) } }.pickerStyle(.segmented)
                if !store.problem.isEmpty { LoadProblem(text: store.problem) { Task { await store.load() } } }
                if !store.loaded { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                else if shown.isEmpty, store.problem.isEmpty { Text(query.isEmpty ? "No requests here." : "No requests match your search.").foregroundColor(.muted).frame(maxWidth: .infinity, minHeight: 120) }
                ForEach(shown) { entry in
                    NavigationLink { RequestDetail(entry: entry) { await store.load() } } label: { row(entry) }.buttonStyle(.plain)
                }
            }
            .padding(16)
        }
        .searchBox($query, "Search requests")
        .refreshable { await store.load() }
        .background(PageBackground())
        .navigationTitle("Request")
        .toolbar { if store.canCreate { Button { creating = true } label: { Label("New request", systemImage: "plus") } } }
        .task(id: session.workspace) { await store.load() }
        .sheet(isPresented: $creating) { NavigationStack { AccessForm(record: nil) { _ in box = .mine; await store.load() } } }
    }

    private func row(_ entry: RequestEntry) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(JSON.first(entry.record.employee.nickname, entry.record.employee.name, entry.record.fields.name)).font(.subheadline.weight(.semibold))
                Spacer()
                StateBadge(text: entry.state)
            }
            Text(entry.kind.title).font(.headline)
            Text([entry.scope, entry.record.fields.name.text].filter { !$0.isEmpty }.joined(separator: " · ")).font(.subheadline).foregroundColor(.muted)
            Text(JSON(entry.changed).pacificTime).font(.footnote).foregroundColor(.muted)
        }
        .foregroundColor(.navy).card(16)
    }
}

struct StateBadge: View {
    var text: String
    private var color: Color {
        switch text {
        case "Approved", "Completed", "Active", "Enabled": return .good
        case "Rejected", "Disabled": return .bad
        case "Pending", "Needs revision": return .amber
        default: return .muted
        }
    }
    var body: some View { Text(text).font(.caption.bold()).foregroundColor(color).padding(.horizontal, 10).padding(.vertical, 5).background(color.opacity(0.12), in: Capsule()) }
}

/// Label and value lines used by the detail pages.
struct Facts: View {
    var rows: [(String, String)]
    var body: some View {
        VStack(spacing: 10) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(alignment: .firstTextBaseline) {
                    Text(row.0).foregroundColor(.muted)
                    Spacer(minLength: 16)
                    // An email address stays on one line and gets a little smaller when it is long.
                    Text(row.1.isEmpty ? "—" : row.1).foregroundColor(.navy).multilineTextAlignment(.trailing).lineLimit(row.1.contains("@") ? 1 : nil).minimumScaleFactor(0.6).textSelection(.enabled)
                }
                .font(.subheadline)
            }
        }
    }
}

/// One step of a request, as in the Request Timeline of has-station.com.
private struct TimelineStep {
    enum Look { case done, rejected, current, upcoming }
    var title: String
    var badge: String
    var look: Look
    var name = ""
    var photo = ""
    var at = ""
    var remark = ""
    var canRecall = false

    private static let badges = ["submit": "Submitted", "approve": "Approved", "complete": "Completed", "reject": "Rejected", "transfer": "Transferred", "return": "Returned for revision", "recall": "Recalled", "revision": "Revised", "review-profile": "Reviewed", "processing": "Processing"]

    init(title: String, badge: String, look: Look, person: JSON = JSON(), fallback: String = "", event: JSON = JSON(), canRecall: Bool = false) {
        self.title = title
        self.badge = badge
        self.look = look
        let who = event.exists ? event : person
        let shown = JSON.first(who.nickname, who.name)
        name = shown.isEmpty ? fallback : shown
        photo = who.avatar.text
        at = event.at.pacificTime
        remark = [event.targetName.text.isEmpty ? "" : "To " + event.targetName.text, event.note.text].filter { !$0.isEmpty }.joined(separator: " · ")
        self.canRecall = canRecall
    }

    /// A past event, by what was done.
    init(event: JSON) {
        let action = event.action.text
        let title = action == "review-profile" ? "Employee profile review" : action == "submit" ? "Employee" : JSON.first(event.position, event.label)
        self.init(title: title.isEmpty ? "Reviewer" : title, badge: Self.badges[action] ?? JSON.first(event.label, event.action), look: action == "reject" ? .rejected : .done, event: event)
    }

    /// Employee, profile review, approval and completion, with every return, transfer and recall in between.
    static func access(_ record: JSON) -> [TimelineStep] {
        let history = record.history.list, status = record.status.text, draft = status == "draft"
        let submitted = history.lastIndex { $0.action.text == "submit" }
        let review = record.approvals.list.last ?? JSON()
        let reviewed = history.lastIndex { review.exists && $0.action.text == review.action.text && $0.at.text == review.at.text && $0.employeeId.text == review.employeeId.text }
        let profile = record.profileReview, waits = status == "pending" && !profile.exists
        let middle: Set<String> = ["approve", "reject", "return", "transfer", "recall"]
        let start = submitted ?? -1

        var steps = history.enumerated().filter { $0.offset < start && $0.element.action.text != "processing" }.map { TimelineStep(event: $0.element) }
        steps.append(TimelineStep(title: "Employee", badge: draft ? "Revision required" : "Submitted", look: draft ? .current : .done, person: record.employee, event: submitted.map { history[$0] } ?? JSON()))
        steps.append(TimelineStep(title: "Employee profile review", badge: profile.exists ? "Reviewed" : waits ? "Pending review" : draft ? "Awaiting revision" : "Not recorded",
                                  look: profile.exists ? .done : waits ? .current : .upcoming, fallback: "System Admin", event: profile))
        steps += history.enumerated().filter { $0.offset > start && $0.offset != reviewed && middle.contains($0.element.action.text) }.map { TimelineStep(event: $0.element) }
        let position = record.reviewer.position.text
        let answer = review.exists ? (status == "rejected" ? "Rejected" : "Approved") : draft ? "Awaiting revision" : waits ? "Awaiting profile review" : "Pending approval"
        let answerLook: Look = review.exists ? (status == "rejected" ? .rejected : .done) : draft || waits ? .upcoming : .current
        steps.append(TimelineStep(title: position.isEmpty ? "System Admin" : position, badge: answer, look: answerLook, person: record.reviewer, fallback: "System Admin", event: review, canRecall: record.canRecall.bool))
        let end = history.last { $0.action.text == "complete" } ?? JSON()
        steps.append(TimelineStep(title: "Automatic completion", badge: end.exists ? "Completed" : status == "rejected" ? "Not required" : status == "approved" ? "Awaiting completion" : "Awaiting approval",
                                  look: end.exists ? .done : status == "approved" ? .current : .upcoming, fallback: "System", event: end))
        return steps
    }
}

private struct RequestTimeline: View {
    var steps: [TimelineStep]
    var busy: Bool
    var recall: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Request Timeline").font(.headline).foregroundColor(.navy)
            Text("Track the approval flow for this request").font(.footnote).foregroundColor(.muted).padding(.top, 2).padding(.bottom, 14)
            ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
                HStack(alignment: .top, spacing: 12) {
                    VStack(spacing: 0) {
                        marker(step.look).padding(.top, 14)
                        if index < steps.count - 1 { Rectangle().fill(Color(hex: 0xA9C9D8)).frame(width: 2).frame(maxHeight: .infinity).padding(.bottom, -14) }
                    }
                    .frame(width: 30)
                    line(step).padding(.bottom, index < steps.count - 1 ? 12 : 0)
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
    }

    @ViewBuilder private func marker(_ look: TimelineStep.Look) -> some View {
        switch look {
        case .done: Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)).foregroundColor(.white).frame(width: 30, height: 30).background(Color(hex: 0x1FA67A), in: Circle())
        case .rejected: Image(systemName: "xmark").font(.system(size: 13, weight: .bold)).foregroundColor(.white).frame(width: 30, height: 30).background(Color.bad, in: Circle())
        case .current: Circle().fill(Color.brand).frame(width: 12, height: 12).frame(width: 30, height: 30).background(Color.white, in: Circle()).overlay(Circle().stroke(Color.brand, lineWidth: 2))
        case .upcoming: Circle().stroke(Color(hex: 0xA9BDD6), lineWidth: 2).frame(width: 16, height: 16).frame(width: 30, height: 30)
        }
    }

    private func line(_ step: TimelineStep) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 10) {
                Avatar(profile: Profile(name: step.name, avatar: step.photo), size: 36)
                VStack(alignment: .leading, spacing: 2) {
                    Text(step.title).font(.subheadline.bold()).foregroundColor(.navy)
                    if !step.name.isEmpty { Text(step.name).font(.footnote).foregroundColor(.navy) }
                }
                Spacer(minLength: 4)
                badge(step)
            }
            if !step.at.isEmpty { Text(step.at).font(.footnote).foregroundColor(.muted) }
            if !step.remark.isEmpty { Text(step.remark).font(.footnote).foregroundColor(.navy).textSelection(.enabled) }
            if step.canRecall { Button("Recall", action: recall).buttonStyle(OutlineButton()).disabled(busy) }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.opacity(0.75), in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color(hex: 0xCFE0F5)))
    }

    private func badge(_ step: TimelineStep) -> some View {
        let color: Color = step.look == .done ? .good : step.look == .rejected ? .bad : step.look == .current ? .brand : .muted
        return Text(step.badge).font(.caption.bold()).foregroundColor(color).multilineTextAlignment(.center).padding(.horizontal, 9).padding(.vertical, 5).background(color.opacity(0.12), in: Capsule())
    }
}

// MARK: - One request

private struct AccountTask: Identifiable {
    let id = UUID()
    var data: JSON
    var user: JSON?
}

struct RequestDetail: View {
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @State var entry: RequestEntry
    var changed: () async -> Void
    @State private var note = ""
    @State private var problem = ""
    @State private var busy = false
    @State private var needsPasskey = false
    @State private var editing = false
    @State private var askDelete = false
    @State private var people: [JSON]?
    // New access: the sign-in account this request asks for
    @State private var account = JSON()
    @State private var pending: JSON?
    @State private var assigning: AccountTask?
    // Account recovery review
    @State private var targets: [JSON] = []
    @State private var target = ""
    @State private var newEmail = ""
    @State private var identityNote = ""
    @State private var identityVerified = false
    @State private var recreate = false
    @State private var lookup = JSON()

    private var record: JSON { entry.record }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 14) {
                    HStack(alignment: .top) {
                        Text(record.title.text.isEmpty ? entry.kind.title : record.title.text).font(.title3.bold()).foregroundColor(.navy)
                        Spacer()
                        StateBadge(text: entry.state)
                    }
                    Facts(rows: entry.kind == .access ? accessFacts : recoveryFacts)
                    if entry.kind == .recovery { Text(record.fields.reason.text).font(.subheadline).foregroundColor(.navy) }
                }
                .card()
                if lookup.exists { accountStatus }
                if entry.kind == .access { accessActions } else { recoveryActions }
                if !problem.isEmpty { Notice(text: problem, error: true) }
                if needsPasskey { Button("Verify with Face ID again") { Task { await reverify() } }.buttonStyle(FilledButton()).disabled(busy) }
                RequestTimeline(steps: entry.kind == .access ? TimelineStep.access(record) : record.history.list.map { TimelineStep(event: $0) }, busy: busy) { Task { await save("/recall", [:]); await loadAccount() } }
                if record.canDelete.bool { Button { askDelete = true } label: { Text("Delete request").foregroundColor(.bad).frame(maxWidth: .infinity) }.buttonStyle(OutlineButton()).disabled(busy) }
            }
            .padding(16)
        }
        .refreshable { await refresh() }
        .background(PageBackground())
        .navigationTitle("Case details").navigationBarTitleDisplayMode(.inline)
        .task { await refresh() }
        .sheet(item: $assigning) { task in
            NavigationStack {
                AccountForm(data: task.data, user: task.user, request: record) { await accountMade() }
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { assigning = nil } } }
            }
        }
        .sheet(isPresented: $editing) { NavigationStack { AccessForm(record: record) { latest in entry.record = latest; await changed() } } }
        .sheet(isPresented: Binding(get: { people != nil }, set: { if !$0 { people = nil } })) { PersonPicker(title: "Transfer to", people: people ?? []) { person in Task { await transfer(person) } } }
        .confirmationDialog("Delete this request? It will be removed from requests and approvals.", isPresented: $askDelete, titleVisibility: .visible) {
            Button("Delete request", role: .destructive) { Task { await remove() } }
        }
    }

    // MARK: New access

    private var accessFacts: [(String, String)] {
        let fields = record.fields
        return [("Employee", fields.name.text), ("Position", fields.position.text), ("EID", fields.eid.text), ("Sign-in ID", fields.email.text), ("Station / Account", entry.scope), ("Remark", fields.rmk.text),
                ("Requested by", record.employee.name.text), ("Welcome email", record.welcomeEmail.status.text)]
    }

    @ViewBuilder private var accessActions: some View {
        if record.automation.status.text == "manual", record.status.text == "pending", !accountReady { Notice(text: record.automation.reason.text).card() }
        if record.canEdit.bool { Button("Edit and resubmit") { editing = true }.buttonStyle(FilledButton()).disabled(busy) }
        if record.canReview.bool {
            let reviewed = record.profileReview.exists
            if reviewed { accountStep }
            VStack(alignment: .leading, spacing: 14) {
                Text("Your review").font(.headline).foregroundColor(.navy)
                Text(reviewed ? "Review and approve this request." : record.fields.eid.text.isEmpty ? "Return for revision to request the employee EID." : "Check the employee name and EID against employee records, then review the requested sign-in ID.").font(.subheadline).foregroundColor(.muted)
                TextField("Review remarks", text: $note, axis: .vertical).lineLimit(2...6).padding(.vertical, 12).modifier(InputBox())
                if reviewed, accountReady || pending == nil { Button("Approve") { Task { await approveAccess() } }.buttonStyle(FilledButton()) }
                else if !record.fields.eid.text.isEmpty { Button("Confirm profile reviewed") { decide("review-profile") }.buttonStyle(FilledButton()) }
                HStack {
                    Button("Return") { decide("return", noteNeeded: true) }.buttonStyle(OutlineButton())
                    Button("Reject") { decide("reject", noteNeeded: true) }.buttonStyle(OutlineButton())
                    Button("Transfer") { Task { await perform { people = try await API.shared.load("/new-access-api/\(record.id)/transfer-options").people.list } } }.buttonStyle(OutlineButton())
                }
            }
            .disabled(busy).card()
        }
    }

    private var accountReady: Bool { account.exists_.bool && !account.disabled.bool && waiting == nil }
    /// The login exists, but belongs to no employee profile yet.
    private var waiting: JSON? {
        let email = record.fields.email.text.lowercased()
        return pending?.pending.list.first { $0.email.text.lowercased() == email }
    }

    /// Creating the account by hand, as Processing on has-station.com does.
    @ViewBuilder private var accountStep: some View {
        if accountReady {
            let created = account.createdAt.pacificTime
            Notice(text: "The sign-in account is ready" + (created.isEmpty ? "." : ", created \(created).") + " Approve to finish this request.").card()
        } else if account.exists_.bool, account.disabled.bool {
            Notice(text: "The sign-in account exists but is not active yet. Pull down to refresh; if it stays like this, review it in People & Access.").card()
        } else if account.exists, let pending {
            VStack(alignment: .leading, spacing: 14) {
                Text(waiting == nil ? "Create account" : "Assign account").font(.headline).foregroundColor(.navy)
                Text(waiting == nil ? "Check the title, main account and reporting manager. A welcome email is sent, and this request is approved." : "This login exists but has no employee profile. Link it to finish this request.").font(.subheadline).foregroundColor(.muted)
                Button(waiting == nil ? "Create account" : "Assign account") { assigning = AccountTask(data: pending, user: waiting) }.buttonStyle(FilledButton())
            }
            .disabled(busy).card()
        }
    }

    /// Only people who may create logins get the list; for others the step stays hidden.
    private func loadAccount() async {
        guard record.canReview.bool, record.profileReview.exists else { return }
        pending = try? await API.shared.load("/employee-admin-api/pending?refresh=1")
        do { account = try await API.shared.load("/new-access-api/check-account", body: ["identifier": record.fields.email.text, "requestId": record.id]) }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func accountMade() async {
        await perform { entry.record = try await API.shared.load(entry.kind.api + "/" + record.id) }
        guard problem.isEmpty, record.status.text == "pending" else { return }
        await save("/decision", ["action": "approve", "note": note.isEmpty ? "Account created; approved automatically." : note])
        if !problem.isEmpty { problem = "The account is ready, but approval did not finish. " + problem }
        await loadAccount()
    }

    private func decide(_ action: String, noteNeeded: Bool = false) {
        let remark = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if noteNeeded, remark.isEmpty { problem = "Enter a reason for rejection or return."; return }
        Task {
            await save("/decision", ["action": action, "note": remark])
            if action == "review-profile" { await loadAccount() }
        }
    }

    /// Approving finishes the request, so the sign-in account has to exist first.
    private func approveAccess() async {
        var ready = false
        await perform {
            let account = try await API.shared.load("/new-access-api/check-account", body: ["identifier": record.fields.email.text])
            if account.disabled.bool { throw APIError(message: "This sign-in account is disabled. Review it in People & Access before approving.") }
            if !account.exists_.bool { throw APIError(message: "The sign-in account does not exist yet. Someone who can create accounts has to create it first.") }
            ready = true
        }
        if ready { await save("/decision", ["action": "approve", "note": note.isEmpty ? "Approve" : note]) }
    }

    private func transfer(_ person: JSON) async {
        people = nil
        await save("/decision", ["action": "transfer", "employeeId": person.id, "note": note])
    }

    // MARK: Account recovery

    private var issue: String { record.fields.issueKey.text }
    private var picksEmployee: Bool { ["email-access", "verification-expired", "passkey-rebuild"].contains(issue) }

    private var recoveryFacts: [(String, String)] {
        let fields = record.fields, identity = record.identityVerification.text
        var rows = [("Reference", record.reference.text), ("Full name (reference only)", fields.name.text), ("Employee ID", fields.eid.text), ("Station", fields.station.text), ("Account", fields.account.text), ("Request type", fields.issue.text),
                    ("Contact email", fields.email.text), ("Registered email", fields.registeredEmail.text.isEmpty ? "Not provided" : fields.registeredEmail.text),
                    ("Identity verification", identity == "system-verified" ? "Verified automatically" : identity == "verified" ? "Verified by administrator" : "Required")]
        if record.emailChange.exists { rows += [("Previous login email", record.emailChange.oldEmail.text), ("New login email", record.emailChange.newEmail.text)] }
        return rows
    }

    private var accountStatus: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Admin account status").font(.headline).foregroundColor(.navy)
            Text(target.isEmpty ? "Matched by the supplied email; this does not verify the requester’s identity." : "Selected employee account.").font(.footnote).foregroundColor(.muted)
            if lookup.account.exists {
                let row = lookup.account
                Facts(rows: [("Employee", row.name.text), ("Login email", row.email.text), ("Title", row.position.text), ("Station / Account", JSON.joined(row.station, row.account)), ("Status", row.disabled.bool ? "Disabled" : "Enabled"),
                             ("Password set", row.passwordSet.bool ? "Yes" : "No"), ("Email", row.emailVerified.bool ? "Verified" : "Unverified"), ("Passkey", row.passkeyCount.int > 0 ? "Yes" : "No"), ("Last sign-in", row.lastHasLogin.pacificTime)])
            } else { Text("No login account matches. Select the correct employee account.").font(.subheadline).foregroundColor(.navy) }
        }
        .card()
    }

    @ViewBuilder private var recoveryActions: some View {
        let reviewing = record.canReview.bool && record.status.text == "pending" && !record.rebuild.oldDeleted.bool
        if issue == "lost-passkey", record.automation.status.text == "manual" { Notice(text: record.automation.reason.text + " Verify identity, then reset the passkeys in the employee security settings.").card() }
        if record.rebuild.state.text == "failed" { Notice(text: record.rebuild.error.text, error: true).card() }
        if record.emailChange.sync.status.text == "failed" { Notice(text: record.emailChange.sync.error.text, error: true).card() }
        if reviewing || record.canClose.bool {
            VStack(alignment: .leading, spacing: 14) {
                Text(reviewing ? "Review request" : "Close case").font(.headline).foregroundColor(.navy)
                if reviewing, picksEmployee {
                    NavigationLink {
                        PersonPicker(title: "Employee account", people: targets) { target = $0.id; Task { await loadLookup() } }
                    } label: {
                        HStack { Text(targets.first { $0.id == target }.map { JSON.joined($0.name, $0.eid, by: " · ") } ?? "Select employee account"); Spacer(); Image(systemName: "chevron.right") }.foregroundColor(.navy).modifier(InputBox())
                    }
                    if issue == "email-access" {
                        TextField("New login email", text: $newEmail).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().modifier(InputBox())
                        Text("Approving sends a verification to this address. The existing account is kept.").font(.footnote).foregroundColor(.muted)
                    } else { Toggle("Delete the old login account, recreate it, and send a new Welcome Email.", isOn: $recreate).font(.subheadline) }
                }
                if reviewing {
                    TextField("How did you verify the employee's identity?", text: $identityNote, axis: .vertical).padding(.vertical, 12).modifier(InputBox())
                    Toggle("I have independently verified this employee's identity.", isOn: $identityVerified).font(.subheadline)
                }
                TextField("Response / resolution", text: $note, axis: .vertical).lineLimit(3...8).padding(.vertical, 12).modifier(InputBox())
                if reviewing {
                    Button("Approve") { Task { await reviewRecovery("approve") } }.buttonStyle(FilledButton())
                    Button { Task { await reviewRecovery("reject") } } label: { Text("Reject").foregroundColor(.bad).frame(maxWidth: .infinity) }.buttonStyle(OutlineButton())
                }
                if record.canClose.bool { Button { Task { await close() } } label: { Text("Close case").frame(maxWidth: .infinity) }.buttonStyle(OutlineButton()) }
            }
            .disabled(busy).card()
        }
        if record.canResendVerification.bool { step("Resend verification email", "/resend-verification") }
        if record.emailChange.sync.status.text == "failed" { step("Retry email synchronization", "/retry-email-sync") }
        if record.canRetryRebuild.bool { step("Retry recreation", "/retry-rebuild") }
        if record.canReopen.bool { step("Re-open", "/reopen") }
    }

    private func step(_ title: String, _ path: String) -> some View {
        Button { Task { await save(path, [:]) } } label: { Text(title).frame(maxWidth: .infinity) }.buttonStyle(OutlineButton()).disabled(busy)
    }

    private func reviewRecovery(_ action: String) async {
        let answer = note.trimmingCharacters(in: .whitespacesAndNewlines), proof = identityNote.trimmingCharacters(in: .whitespacesAndNewlines)
        if answer.count < 10 { problem = "Enter a response or resolution note (at least 10 characters)."; return }
        if action == "approve" {
            if !identityVerified || proof.count < 10 { problem = "Verify the employee identity and record your verification method before approving."; return }
            if picksEmployee, target.isEmpty { problem = "Select the employee account."; return }
            if picksEmployee, issue != "email-access", !recreate { problem = "Confirm login recreation."; return }
            if issue == "email-access", !newEmail.contains("@") { problem = "Enter the new login email."; return }
        }
        await save("/decision", ["action": action, "note": answer, "identityNote": proof, "identityVerified": identityVerified, "recreateConfirmed": recreate, "employeeId": target, "newEmail": newEmail])
    }

    private func close() async {
        let answer = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if answer.count < 10 { problem = "Enter a closure note in Response / resolution (at least 10 characters)."; return }
        await save("/close", ["note": answer])
    }

    private func loadLookup() async {
        let email = JSON.first(record.fields.registeredEmail, record.fields.email)
        var query = URLComponents()
        query.queryItems = [target.isEmpty ? URLQueryItem(name: "email", value: email) : URLQueryItem(name: "employeeId", value: target)]
        guard !target.isEmpty || !email.isEmpty, let text = query.percentEncodedQuery else { return }
        lookup = (try? await API.shared.load("/admin-accounts-api/lookup?" + text.replacingOccurrences(of: "+", with: "%2B"))) ?? JSON()
    }

    // MARK: Saving

    private func perform(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        do { try await work() }
        catch let error as APIError {
            needsPasskey = ["PASSKEY_REAUTH_REQUIRED", "REAUTH_REQUIRED", "PASSKEY_REQUIRED"].contains(error.code)
            problem = error.message
        } catch { problem = error.localizedDescription }
    }

    private func save(_ path: String, _ fields: [String: Any]) async {
        await perform {
            _ = try await API.shared.load(entry.kind.api + "/" + record.id + path, body: fields.merging(["revision": record.revision.int]) { $1 })
            note = ""
            entry.record = try await API.shared.load(entry.kind.api + "/" + record.id)
            await changed()
        }
    }

    private func remove() async {
        await perform {
            _ = try await API.shared.load(entry.kind.api + "/" + record.id + "/lifecycle", body: ["action": "delete", "revision": record.revision.int])
            await changed()
            dismiss()
        }
    }

    private func reverify() async {
        await perform { try await session.confirmPasskey() }
        if problem.isEmpty { needsPasskey = false }
    }

    private func refresh() async {
        guard !busy else { return }
        do {
            entry.record = try await API.shared.load(entry.kind.api + "/" + record.id)
            if entry.kind == .access { if note.isEmpty { note = record.reviewDraft.note.text }; await loadAccount(); return }
            if newEmail.isEmpty { newEmail = record.fields.email.text }
            if record.canReview.bool, picksEmployee { targets = try await API.shared.load(entry.kind.api + "/" + record.id + "/targets").employees.list }
            await loadLookup()
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

// MARK: - New access form

struct AccessForm: View {
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject private var session: Session
    var record: JSON?
    var saved: (JSON) async -> Void
    private static let titles = ["Regional Manager", "General Manager", "Business Manager", "Duty Manager", "Senior Supervisor", "Supervisor", "Lead", "Agent"]
    @State private var fields = ["name": "", "position": "Agent", "eid": "", "email": "", "station": "", "account": "", "rmk": ""]
    @State private var reference = UUID().uuidString.lowercased()
    @State private var check = ""
    @State private var taken = false
    /// The employee who already uses this sign-in ID; further accounts can be added to them directly.
    @State private var existing: JSON?
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        Form {
            Section {
                TextField("Employee name", text: field("name")).textContentType(.name)
                Picker("Position", selection: field("position")) { ForEach(Self.titles, id: \.self) { Text($0).tag($0) } }
                TextField("EID", text: field("eid")).keyboardType(.numberPad)
            }
            Section {
                TextField("Hallmark email or email", text: field("email")).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                if !check.isEmpty { Text(check).font(.footnote).foregroundColor(taken ? .bad : .muted) }
            }
            if let existing { ExistingAccounts(match: existing, identifier: (fields["email"] ?? "").trimmingCharacters(in: .whitespaces)).id(existing.employee.id) }
            Section {
                TextField("Station", text: field("station")).textInputAutocapitalization(.characters).autocorrectionDisabled()
                TextField("Main account", text: field("account")).textInputAutocapitalization(.characters).autocorrectionDisabled()
                TextField("Remark (optional)", text: field("rmk"), axis: .vertical)
            } footer: {
                Text("When the reporting manager is clear, the account and welcome email are created automatically. Other requests go to System Admin for processing.")
            }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle(record == nil ? "Request New Access" : "Edit request").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Submit") { Task { await submit() } }.disabled(busy || taken) }
        }
        .onAppear(perform: fill)
        .task(id: fields["email"]) { await checkAccount() }
    }

    private func field(_ key: String) -> Binding<String> { Binding(get: { fields[key] ?? "" }, set: { fields[key] = $0 }) }

    private func fill() {
        guard fields["station"] == "" else { return }
        if let record {
            for key in fields.keys where record.fields[key].exists { fields[key] = record.fields[key].text }
            reference = record.id
        } else {
            fields["station"] = session.workspace?.station ?? ""
            fields["account"] = session.workspace?.account ?? ""
        }
    }

    private func checkAccount() async {
        check = ""
        taken = false
        existing = nil
        let identifier = (fields["email"] ?? "").trimmingCharacters(in: .whitespaces)
        guard identifier.count >= 3, (try? await Task.sleep(nanoseconds: 500_000_000)) != nil else { return }
        guard let result = try? await API.shared.load("/new-access-api/check-account", body: ["identifier": identifier, "requestId": reference]), !Task.isCancelled else { return }
        taken = result.exists_.bool
        // A request being corrected keeps its own person.
        existing = taken && record == nil && result.employee.exists ? result : nil
        let created = result.createdAt.pacificTime
        check = !taken ? "No existing sign-in account found."
            : result.disabled.bool ? "This sign-in account already exists and is disabled. Contact an administrator."
            : "This sign-in account already exists" + (created.isEmpty ? "." : " (created \(created)).") + " No new account request is needed."
    }

    private func submit() async {
        let clean = fields.mapValues { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
        guard !["name", "eid", "email", "station", "account"].contains(where: { (clean[$0] ?? "").isEmpty }) else { problem = "Fill in every field except the remark."; return }
        busy = true
        defer { busy = false }
        do {
            var body: [String: Any] = ["requestId": reference, "fields": clean]
            if let record { body["revision"] = record.revision.int }
            let result = try await API.shared.load("/new-access-api", body: body)
            await saved(result)
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

/// Someone who already has a login: shows their accounts and adds a 2nd or 3rd one without a request.
struct ExistingAccounts: View {
    @State var match: JSON
    var identifier: String
    @State private var added: [Workspace] = []
    @State private var message = ""
    @State private var problem = ""
    @State private var busy = false

    private var current: [Workspace] { match.employee.accounts.list.map(Self.place) }
    private static func place(_ row: JSON) -> Workspace { Workspace(station: row.station.text, account: row.account.text) }

    var body: some View {
        let slots = current + added
        Section {
            VStack(alignment: .leading, spacing: 2) {
                Text(match.employee.name.text).font(.headline).foregroundColor(.navy)
                Text(match.employee.position.text).font(.footnote).foregroundColor(.muted)
            }
            ForEach(Array(slots.enumerated()), id: \.offset) { index, place in
                HStack {
                    LabeledContent(["Main account", "2nd account", "3rd account"][min(index, 2)], value: place.label)
                    if index >= current.count { Button { added.remove(at: index - current.count) } label: { Image(systemName: "xmark.circle.fill") }.buttonStyle(.borderless).accessibilityLabel("Remove \(place.label)") }
                }
            }
            if match.canAddAccounts.bool {
                if slots.count < 3 {
                    Menu {
                        ForEach(match.accountChoices.list.map(Self.place).filter { !slots.contains($0) }, id: \.self) { place in Button(place.label) { message = ""; added.append(place) } }
                    } label: { Label(slots.count == 1 ? "Add 2nd account" : "Add 3rd account", systemImage: "plus.circle") }
                }
                if !added.isEmpty { Button("Save accounts") { Task { await save() } }.disabled(busy) }
            }
            if !message.isEmpty { Label(message, systemImage: "checkmark.circle.fill").foregroundColor(.good) }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        } header: { Text("Existing employee") } footer: {
            if !match.canAddAccounts.bool { Text("You can view the existing employee. Account assignment requires additional access.") }
        }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            let accounts = (current + added).map { ["station": $0.station, "account": $0.account] }
            match = try await API.shared.load("/new-access-api/existing-accounts", body: ["identifier": identifier, "employeeId": match.employee.id, "revision": match.revision.int, "accounts": accounts])
            added = []
            message = "Accounts saved."
        } catch { problem = error.localizedDescription }
    }
}

/// A searchable list of employees.
struct PersonPicker: View {
    @Environment(\.dismiss) private var dismiss
    var title: String
    var people: [JSON]
    var picked: (JSON) -> Void
    @State private var query = ""

    var body: some View {
        let words = query.lowercased().split(separator: " ")
        let shown = people.filter { person in
            let text = JSON.joined(person.name, person.nickname, person.eid, person.email, person.station, person.account, person.position, by: " ").lowercased()
            return words.allSatisfy { text.contains($0) }
        }
        NavigationStack {
            List(shown) { person in
                Button { picked(person); dismiss() } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(person.name.text).font(.headline).foregroundColor(.navy)
                        Text(JSON.joined(person.position, person.station, person.account, person.eid, person.email, by: " · ")).font(.footnote).foregroundColor(.muted)
                    }
                }
            }
            .wavePage()
            .searchBox($query, "Name, employee ID, station or account")
            .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
        }
    }
}
