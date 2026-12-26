import SwiftUI
import Combine
import PhotosUI
import QuickLook

struct PBBView: View {
    @StateObject private var store = PBBStore()
    @Environment(\.scenePhase) private var phase
    @Environment(\.tabShown) private var shown
    @State private var askLeave = false
    @State private var configuring: Workspace?
    @State private var showsDashboard = false
    @EnvironmentObject private var session: Session

    var body: some View {
        GeometryReader { area in ScrollViewReader { scroll in
            ScrollView {
                VStack(alignment: .leading, spacing: 13) {
                    header.id("top")
                    if let logic = store.logic {
                        if logic.record == nil { GateScreen(store: store, logic: logic) } else { ChecklistScreen(store: store, logic: logic, height: area.size.height, leave: leave) }
                    } else if !store.loadError.isEmpty {
                        LoadProblem(text: store.loadError) { Task { await store.load() } }
                    } else {
                        ProgressView().frame(maxWidth: .infinity, minHeight: 240)
                    }
                }
                .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 16)
            }
            .scrollDismissesKeyboard(.interactively)
            // Without a navigation bar a scrolled page would run under the clock.
            .clipped()
            .onChange(of: store.logic?.screen) { _ in withAnimation { scroll.scrollTo("top", anchor: .top) } }
        } }
        .background(PageBackground(picture: "PlatinumPage"))
        .task { if store.logic == nil { await store.load() } }
        .onChange(of: phase) { now in
            if now == .active { if shown { Task { await store.returned() } } } else if now == .background { store.stop() }
        }
        .onDisappear { store.stop() }
        .onChange(of: shown) { now in if !now { store.stop() } else if store.logic != nil { Task { await store.returned() } } }
        .sheet(item: $store.noReport) { NoReportSheet(store: store, report: $0) }
        .quickLookPreview($store.document)
        // Flights or PBB IDs may have changed: show them at once.
        .sheet(item: $configuring, onDismiss: { Task { await store.returned() } }) { scope in NavigationStack { FlightConfigView(scope: scope, inSheet: true) } }
        .sheet(isPresented: $showsDashboard) {
            NavigationStack {
                CoverageView(qa: false).toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { showsDashboard = false } } }
            }
        }
        .confirmationDialog("You have not signed yet. This checklist is not complete until you sign.", isPresented: $askLeave, titleVisibility: .visible) {
            Button("Leave without signing", role: .destructive) { Task { await store.leave() } }
        }
    }

    private func leave() {
        if store.logic?.needsSignature == true { askLeave = true } else { Task { await store.leave() } }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("Jet Bridge").font(.title.bold()).foregroundColor(.navy)
                Spacer()
                if let logic = store.logic { accountMenu(logic) }
                ProfileButton()
            }
            HStack(spacing: 8) {
                if !store.status.isEmpty, !["Live", "Saved · Shared live", "Shared checklist opened"].contains(store.status) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Circle().fill(store.status.hasPrefix("Connection") ? Color.amber : Color.good).frame(width: 8, height: 8)
                        Text(store.status).font(.footnote).foregroundColor(.muted).lineLimit(2).minimumScaleFactor(0.7)
                    }
                    .accessibilityElement(children: .combine)
                }
                Spacer(minLength: 0)
                if let context = store.logic?.context, context.canConfigure == true {
                    shortcut("Config", "gearshape.fill") { configuring = context.employee.scope }
                }
                if store.logic?.context.dashboard == true, session.previewRole?.dashboard != false {
                    shortcut("Dashboard", "chart.bar.fill") { showsDashboard = true }
                }
            }
        }
    }

    private func shortcut(_ title: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 5) { Image(systemName: icon).font(.footnote); Text(title) }
                .font(.subheadline.weight(.semibold)).foregroundColor(.brand).lineLimit(1).fixedSize()
                .padding(.horizontal, 13).frame(height: 44)
                .background(Crystal(look: .neutral, radius: 22))
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private func accountMenu(_ logic: PBBLogic) -> some View {
        let options = PBBLogic.accountOptions(logic.context), current = logic.context.employee.scope
        if options.count > 1 {
            Menu {
                ForEach(options, id: \.self) { option in
                    Button { Task { await store.switchAccount(option) } } label: {
                        if option == current { Label(option.label, systemImage: "checkmark") } else { Text(option.label) }
                    }
                }
            } label: {
                HStack(spacing: 5) { Text(current.label); Image(systemName: "chevron.up.chevron.down").font(.caption2) }
                    .font(.subheadline.weight(.semibold)).foregroundColor(.brand).padding(.horizontal, 16).frame(height: 44)
                    .background(Crystal(look: .neutral, radius: 22))
            }
            .disabled(store.busy || logic.record != nil && !store.strokes.isEmpty)
            .accessibilityLabel("Switch current account, \(current.label)")
        } else {
            Text(current.label).font(.subheadline.weight(.semibold)).foregroundColor(.brand)
        }
    }
}

// MARK: - Gate and bridge

private struct GateScreen: View {
    @ObservedObject var store: PBBStore
    var logic: PBBLogic
    @FocusState private var typing: Bool
    @State private var reset: PBBRecord?

    var body: some View {
        ForEach(logic.unfinished) { item in
            Button { store.resume(item) } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 3) {
                        Text("Not finished: \(item.record.flightNo) · \(item.record.bridge)").font(.headline)
                        Text("\(item.record.operation.label) · \(item.role.title) · signature missing").font(.footnote)
                    }
                    Spacer()
                    Text("Continue").font(.subheadline.bold())
                    Image(systemName: "arrow.right")
                }
                .foregroundColor(Color(hex: 0x7A3A05)).padding(16)
                .background(Color(hex: 0xFFF4DB), in: RoundedRectangle(cornerRadius: 16))
                .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color(hex: 0xF0A31A), lineWidth: 1.5))
            }
            .buttonStyle(.plain).disabled(store.busy)
        }
        gateCard
        person
        bridges
    }

    private var gateCard: some View {
        let held = logic.heldGate != nil
        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Confirm Gate").font(.title2.bold()).foregroundColor(.navy)
                    Text("\(logic.context.employee.scope.label)  ·  \(logic.context.date)  ·  \(logic.operation.label)").font(.footnote).foregroundColor(.navy)
                }
                Spacer(minLength: 8)
                if logic.towAvailable {
                    Button { store.logic?.toggleTow() } label: {
                        Text("TOW").font(.subheadline.bold()).foregroundColor(logic.towExpanded ? .brand : .navy).frame(width: 60, height: 44)
                            .background { if logic.towExpanded { Crystal(look: .selected, radius: 14) } }
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain).padding(.top, -8).padding(.trailing, -8)
                    .accessibilityAddTraits(logic.towExpanded ? .isSelected : [])
                }
            }
            HStack(alignment: .top, spacing: 16) {
                VStack(alignment: .leading, spacing: 8) {
                    Label("Flight number", systemImage: "airplane").font(.footnote.bold()).foregroundColor(.navy).frame(minHeight: 28)
                    Menu {
                        ForEach(logic.flightOptions) { option in Button(option.label) { store.logic?.select(option) } }
                    } label: {
                        HStack {
                            Text(logic.selectedOption?.label ?? (logic.flightNo.isEmpty ? "Select" : logic.flightNo)).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
                            Spacer(minLength: 4)
                            Image(systemName: "chevron.down").font(.subheadline.bold())
                        }
                        .foregroundColor(.navy).padding(.horizontal, 14).frame(height: 50).background(Crystal(look: .idle, radius: 13))
                    }
                    .accessibilityLabel("Flight number")
                }
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("Gate").font(.footnote.bold()).foregroundColor(.navy)
                        Spacer()
                        if held {
                            Button("Clear") { Task { await store.clearGate() } }.font(.footnote.bold()).foregroundColor(.brand).frame(minWidth: 44, minHeight: 28).disabled(store.busy)
                        }
                    }
                    .frame(minHeight: 28)
                    TextField("—", text: Binding(get: { logic.gate }, set: { store.logic?.gate = PBBLogic.cleanGate($0) }))
                        .font(.system(size: 44, weight: .bold, design: .serif)).foregroundColor(Color(hex: 0x244A7A)).multilineTextAlignment(.center)
                        .minimumScaleFactor(0.4).textInputAutocapitalization(.characters).autocorrectionDisabled().keyboardType(.asciiCapable)
                        .submitLabel(.done).focused($typing).disabled(held).accessibilityLabel("Gate number")
                        .padding(.horizontal, 10).frame(height: 74).background(GateLens())
                }
            }
            if logic.flightOptions.isEmpty { Notice(text: "No flights configured. Contact your schedule administrator.") }
            if !held {
                Button("Confirm Gate") { typing = false; Task { await store.confirmGate() } }.buttonStyle(FilledButton()).disabled(!logic.canConfirmGate || store.busy)
            }
        }
        .padding(.horizontal, 20).padding(.top, 16).padding(.bottom, 20)
        .background(GatePlate())
    }

    @ViewBuilder private var person: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("My role").font(.headline).foregroundColor(.navy).padding(.leading, 6)
            HStack(spacing: 12) {
                role(.spotter, "person.fill", logic.context.employee.spotter)
                role(.driver, "steeringwheel", logic.canDrive)
            }
        }
        HStack(spacing: 12) {
            Capsule().fill(LinearGradient(colors: [Color(hex: 0xDCE8F5), Color(hex: 0x8FAFD0)], startPoint: .top, endPoint: .bottom)).frame(width: 5).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(logic.context.employee.displayName ?? logic.context.employee.name).font(.headline).foregroundColor(.navy)
                LicenseLines(lines: logic.licenseLines)
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(.leading, 6)
    }

    private func role(_ role: PBBRole, _ icon: String, _ allowed: Bool) -> some View {
        let chosen = logic.role == role
        return Button { store.logic?.role = role; store.strokes = [] } label: {
            Label(role.title, systemImage: icon).font(.headline).frame(maxWidth: .infinity, minHeight: 50)
                .foregroundColor(chosen ? .brand : Color(hex: 0x526579))
                .background(Crystal(look: chosen ? .selected : .neutral, radius: 22))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain).disabled(!allowed).opacity(allowed ? 1 : 0.45).accessibilityAddTraits(chosen ? .isSelected : [])
    }

    private var bridges: some View {
        VStack(alignment: .leading, spacing: 11) {
            HStack(spacing: 0) { ForEach(logic.movementOptions, id: \.self, content: operation) }
                .padding(2).background(Crystal(look: .track, radius: 23))
            if logic.heldGate != nil {
                Text("Select jet bridge").font(.title3.bold()).foregroundColor(.navy).padding(.leading, 4)
                HStack(spacing: 10) { ForEach(["L1", "L2", "L3"], id: \.self, content: bridge) }
            } else {
                Text("Confirm the gate to choose a jet bridge.").font(.footnote).foregroundColor(.muted).padding(.leading, 4)
            }
        }
        .padding(12)
        .background(Crystal(look: .section, radius: 24))
        .confirmationDialog(resetQuestion, isPresented: Binding(get: { reset != nil }, set: { if !$0 { reset = nil } }), titleVisibility: .visible, presenting: reset) { record in
            Button("Reset \(logic.role.title) checks", role: .destructive) { Task { await store.resetBridge(record) } }
        }
    }

    private func operation(_ option: PBBMovement) -> some View {
        let chosen = logic.operation == option
        return Button { store.logic?.selectOperation(option) } label: {
            Text(option.label).font(.subheadline.weight(chosen ? .bold : .semibold)).foregroundColor(.navy).lineLimit(1).minimumScaleFactor(0.7)
                .padding(.horizontal, 6).frame(maxWidth: .infinity, minHeight: 44)
                .background { if chosen { Crystal(look: .segment, radius: 21) } }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityAddTraits(chosen ? .isSelected : [])
    }

    private var resetQuestion: String {
        guard let reset else { return "" }
        let other = logic.role == .driver ? "Spotter" : "Driver"
        return "Reset \(reset.operation.label) \(reset.flightNo) · Gate \(reset.gate) · \(reset.bridge)? This clears only the \(logic.role.title) checks and signature. The \(other) part is kept."
    }

    private func bridge(_ name: String) -> some View {
        let done = logic.bridgeDone(name), progress = !done && logic.bridgeInProgress(name)
        return VStack(spacing: 0) {
            HStack {
                Spacer()
                Button { reset = logic.bridgeRecord(name) } label: { Image(systemName: "arrow.counterclockwise").frame(width: 44, height: 40) }
                    .disabled(store.busy || logic.bridgeRecord(name) == nil).accessibilityLabel("Reset \(name)")
            }
            Button { Task { await store.openBridge(name) } } label: {
                VStack(spacing: 6) {
                    Text(name).font(.title.bold())
                    if done { Label("Done", systemImage: "checkmark.circle.fill").font(.subheadline.bold()) }
                    else if progress { Text("In Progress").font(.caption.bold()) }
                    else { Text(" ").font(.caption) }
                }
                .foregroundColor(done ? Color(hex: 0x087B58) : progress ? .amber : .navy).frame(maxWidth: .infinity).padding(.bottom, 13).contentShape(Rectangle())
            }
            .buttonStyle(.plain).disabled(store.busy)
        }
        .background(Crystal(look: done ? .done : progress ? .progress : .idle, radius: 16))
    }
}

struct LicenseLines: View {
    var lines: [PBBLicenseLine]
    var body: some View {
        ForEach(lines, id: \.text) { line in
            Text(line.text).font(.footnote).foregroundColor(line.level == .invalid ? .bad : line.level == .warning ? .amber : .muted)
        }
    }
}

// MARK: - Open checklist

private struct ChecklistScreen: View {
    @ObservedObject private var nicknames = Nicknames.shared
    @ObservedObject var store: PBBStore
    var logic: PBBLogic
    /// The visible height of the page.
    var height: CGFloat
    var leave: () -> Void

    var body: some View {
        if let record = logic.record {
            let screen = logic.screen
            if ![.completed, .spotterDone, .driverDone].contains(screen) {
                Button(action: leave) { Label("Today's bridges", systemImage: "arrow.left") }.buttonStyle(OutlineButton()).disabled(store.busy)
                if ![.notQualified, .otherEmployee].contains(screen) { StepBar(steps: logic.steps) }
            }
            switch screen {
            case .gate: EmptyView()
            case .completed: completed(record)
            case .spotterDone:
                done(record, art: "signed", label: "ALL SET", title: "Spotter section complete", text: "Your signature has been saved. The Driver works separately and does not wait for you.")
            case .driverDone:
                done(record, art: "signed", label: "SIGNATURE SAVED", title: "Driver signature saved", text: "Waiting for the Spotter signature. The checklist will submit automatically when both signatures are saved.", pdf: true)
            case .notQualified: Notice(text: "You are not qualified for this role. Cannot drive PBB without a valid qualification.", error: true).card()
            case .otherEmployee: Notice(text: "This role belongs to another employee. You can view shared progress.").card()
            case .questions(let phase, let index): questions(phase, index, record)
            case .sign:
                SignPanel(store: store, logic: logic, record: record)
                if logic.role == .spotter { ready(record) }
                if logic.role == .spotter, record.kind == "departure" { spotterPosition }
            case .startMovement: startMovement(record)
            case .moving: moving(record)
            }
            timeLine(record)
        }
    }

    private func questions(_ phase: String, _ index: Int, _ record: PBBRecord) -> some View {
        let list = logic.questions(phase), item = list[index], value = logic.answer(item)
        let title = phase == "pre" ? "Pre-movement · \(logic.role.title)" : record.kind == "departure" ? "After retraction" : "After docking"
        return VStack(alignment: .leading, spacing: 14) {
            Text(title).font(.title3.bold()).foregroundColor(.navy)
            questionText(item.text).foregroundColor(.navy)
            if let saved = record.evidence?[logic.role.rawValue]?[item.id] {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Reported problem").font(.subheadline.bold()).foregroundColor(.bad)
                    Text(saved.reason ?? "").font(.subheadline)
                }
            }
            SiteImage(name: item.photo).clipShape(RoundedRectangle(cornerRadius: 12))
                // Everything else on this page takes about 530 points: the answers stay in view without scrolling.
                .frame(maxWidth: .infinity, maxHeight: min(250, max(130, height - 530))).accessibilityHidden(true)
            HStack(spacing: 12) {
                answer(item, .yes, "YES", "checkmark", value)
                answer(item, .no, "NO", "xmark", value)
                if item.na == true { answer(item, .notApplicable, "N/A", nil, value) }
            }
            Notice(text: store.feedback, error: store.feedbackIsError)
            Divider()
            HStack {
                Button("Previous") { store.logic?.move(phase, to: index - 1) }.buttonStyle(OutlineButton()).disabled(index == 0 || store.busy)
                Spacer()
                Button("Next") { store.logic?.move(phase, to: index + 1) }.buttonStyle(OutlineButton()).disabled(value == nil || store.busy)
            }
        }
        .card()
    }

    /// On one line where a slightly smaller size allows it; the longest questions wrap at the normal size.
    private func questionText(_ text: String) -> some View {
        ViewThatFits(in: .horizontal) {
            Text(text).font(.headline).lineLimit(1)
            Text(text).font(.callout.weight(.semibold)).lineLimit(1)
            Text(text).font(.subheadline.weight(.semibold)).lineLimit(1)
            Text(text).font(.footnote.weight(.semibold)).lineLimit(1)
            Text(text).font(.headline).fixedSize(horizontal: false, vertical: true)
        }
    }

    private func answer(_ item: PBBItem, _ value: PBBAnswer, _ title: String, _ icon: String?, _ current: PBBAnswer?) -> some View {
        let chosen = current == value
        let color: Color = value == .yes ? .good : value == .no ? .bad : .muted
        return Button { Task { await store.answer(item, value) } } label: {
            HStack(spacing: 6) { if let icon { Image(systemName: icon) }; Text(title) }
                .font(.headline).foregroundColor(value == .yes || chosen ? .white : color).frame(maxWidth: .infinity, minHeight: 60)
                .background(value == .yes || chosen ? color : color.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(chosen ? Color.navy : .clear, lineWidth: 2))
        }
        .buttonStyle(.plain).disabled(store.busy).opacity(store.busy ? 0.5 : 1).accessibilityAddTraits(chosen ? .isSelected : [])
    }

    private func ready(_ record: PBBRecord) -> some View {
        let confirmed = record.isReady(.spotter)
        return VStack(spacing: 12) {
            Image(systemName: "hand.thumbsup").font(.largeTitle).foregroundColor(.good)
            Text("Ready to go").font(.title3.bold()).foregroundColor(.navy)
            Text("All safety conditions have been confirmed.").font(.subheadline).foregroundColor(.muted)
            Button(confirmed ? "Ready confirmed" : "Ready to go") { Task { await store.setReady(true) } }
                .buttonStyle(FilledButton(colors: [Color(hex: 0x12996B), Color(hex: 0x067A4C)])).disabled(confirmed || store.busy)
            if confirmed { Button("Not ready · Withdraw readiness") { Task { await store.setReady(false) } }.buttonStyle(OutlineButton()).disabled(store.busy) }
        }
        .frame(maxWidth: .infinity).card()
    }

    private func startMovement(_ record: PBBRecord) -> some View {
        VStack(spacing: 18) {
            Text("Next: move the bridge").font(.title2.bold()).foregroundColor(.navy)
            Text("Checks are done. Tap below when you start moving the bridge. Afterwards, come back here to \(record.kind == "departure" ? "confirm it is in the box" : "confirm docking") and sign.")
                .font(.subheadline).foregroundColor(.muted).multilineTextAlignment(.center)
            Button("Start Jet Bridge Movement") { Task { await store.startMovement() } }
                .buttonStyle(FilledButton(colors: [Color(hex: 0x12996B), Color(hex: 0x067A4C)])).disabled(store.busy)
            Notice(text: store.feedback, error: store.feedbackIsError)
            Divider()
            Text("Starting confirms Driver readiness. Spotter: \(record.isReady(.spotter) || record.signature(.spotter) != nil ? "Ready" : "in progress") (works separately).")
                .font(.footnote).foregroundColor(.muted)
        }
        .frame(maxWidth: .infinity).card()
    }

    private var spotterPosition: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Spotter position").font(.title3.bold()).foregroundColor(.navy)
            Text("Observe detachment and keep the travel path clear until wheels are inside the stow box.").font(.subheadline).foregroundColor(.navy)
            MovementCard(departure: true)
        }
    }

    @ViewBuilder private func moving(_ record: PBBRecord) -> some View {
        let departure = record.kind == "departure"
        MovementCard(departure: departure)
        Button { Task { await store.dock() } } label: {
            HStack(spacing: 14) {
                Image(systemName: "checkmark.seal.fill").font(.title)
                VStack(alignment: .leading, spacing: 2) {
                    Text(departure ? "Bridge returned to box" : "Docking complete").font(.headline)
                    Text(departure ? "Confirm wheels are fully inside the marked box" : "Continue to After docking").font(.footnote)
                }
                Spacer()
                Image(systemName: "chevron.right")
            }
            .foregroundColor(Color(hex: 0x2B2300)).padding(18)
            .background(LinearGradient(colors: [Color(hex: 0xFFE34D), Color(hex: 0xF6C800)], startPoint: .top, endPoint: .bottom), in: RoundedRectangle(cornerRadius: 16))
        }
        .buttonStyle(.plain).disabled(store.busy).opacity(store.busy ? 0.5 : 1)
        Notice(text: store.feedback, error: store.feedbackIsError)
    }

    private func art(_ kind: String, _ record: PBBRecord) -> some View {
        let names = kind == "complete" ? ["complete-man", "signed-woman", "complete-asian-man"] : ["signed-woman", "complete-man", "signed-asian-woman"]
        let pick = (record.id + (record.resetToken ?? "")).utf8.reduce(0) { ($0 + Int($1)) % names.count }
        return SiteImage(name: names[pick] + "-v1.webp", folder: "/assets/pbb/staff/").frame(maxHeight: 230).frame(maxWidth: .infinity).accessibilityHidden(true)
    }

    private func done(_ record: PBBRecord, art kind: String, label: String, title: String, text: String, pdf: Bool = false) -> some View {
        VStack(spacing: 14) {
            art(kind, record)
            Text(label).font(.caption.bold()).tracking(2).foregroundColor(.good)
            Text(title).font(.title2.bold()).foregroundColor(.navy).multilineTextAlignment(.center)
            Text(text).font(.subheadline).foregroundColor(.muted).multilineTextAlignment(.center)
            if pdf { Button("View PDF") { Task { await store.openPDF() } }.buttonStyle(OutlineButton()).disabled(store.busy) }
            Button("Exit", action: leave).buttonStyle(FilledButton(colors: [Color(hex: 0x12996B), Color(hex: 0x067A4C)])).disabled(store.busy)
            Text("Saved and shared with your team").font(.footnote).foregroundColor(.muted)
        }
        .card()
    }

    private func completed(_ record: PBBRecord) -> some View {
        let discord = record.station == "LAX" && record.account == "MU" ? record.discordDelivery?.status : nil
        let failed = record.delivery?.status == "failed"
        return VStack(spacing: 14) {
            art("complete", record)
            Text("Checklist completed!").font(.title2.bold()).foregroundColor(.navy)
            Text("Both operators signed").font(.headline).foregroundColor(.good)
            Text("\(record.flightNo) · \(record.date) · Gate \(record.gate) · \(record.bridge)").font(.subheadline).foregroundColor(.navy)
            VStack(alignment: .leading, spacing: 10) {
                signer("PBB Driver", record.signature(.driver))
                signer("Spotter", record.signature(.spotter))
                if let discord { row("Discord notification", discord == "sent" ? "Sent" : discord == "failed" ? "Failed" : "Sending…") }
            }
            if failed { Notice(text: record.delivery?.error ?? "PDF generation failed. Please retry.", error: true) }
            if failed || discord == "failed" { Button("Retry PDF / notification") { Task { await store.retryDelivery() } }.buttonStyle(OutlineButton()).disabled(store.busy) }
            Button("View PDF") { Task { await store.openPDF() } }.buttonStyle(OutlineButton()).disabled(store.busy)
            Button("New checklist", action: leave).buttonStyle(FilledButton()).disabled(store.busy)
        }
        .card()
    }

    private func signer(_ title: String, _ signature: PBBSignature?) -> some View {
        row(title, signature?.name.map { nicknames.shown($0) } ?? "—")
    }
    private func row(_ title: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).foregroundColor(.muted)
            Spacer()
            Text(value).foregroundColor(.navy).multilineTextAlignment(.trailing)
        }
        .font(.subheadline)
    }

    @ViewBuilder private func timeLine(_ record: PBBRecord) -> some View {
        if let sync = record.daTimeSync, record.signature(.driver) != nil {
            let departure = record.kind == "departure"
            let state = sync.status == "saved" ? "saved" : sync.status == "failed" ? "pending: \(sync.error ?? "") (automatic retry)" : "saving…"
            Notice(text: "\(departure ? "Push Back Time" : "Block Time"): \(record.blockTime ?? "—") · DA \(departure ? "ATD" : "ATA") \(state)", error: sync.status == "failed")
        }
    }
}

private struct StepBar: View {
    var steps: [PBBLogic.Step]
    var body: some View {
        let current = steps.firstIndex { !$0.done } ?? steps.count, left = steps.count - current
        VStack(alignment: .leading, spacing: 10) {
            Text("**Not finished** · \(left) step\(left == 1 ? "" : "s") left").font(.subheadline).foregroundColor(Color(hex: 0x7A3A05))
            HStack(alignment: .top) {
                ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
                    VStack(spacing: 5) {
                        ZStack {
                            Circle().fill(step.done ? Color.good : index == current ? Color.amber : Color(hex: 0xE8DCC3)).frame(width: 28, height: 28)
                            if step.done { Image(systemName: "checkmark").font(.caption.bold()).foregroundColor(.white) }
                            else { Text("\(index + 1)").font(.footnote.bold()).foregroundColor(index == current ? .white : Color(hex: 0x6B5B3A)) }
                        }
                        Text(step.label).font(.caption.weight(.semibold)).foregroundColor(step.done ? .good : index == current ? .amber : Color(hex: 0x6B5B3A))
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .padding(14)
        .background(Color(hex: 0xFFF6E0), in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color(hex: 0xF0A31A), lineWidth: 1.5))
        .accessibilityElement(children: .combine)
    }
}

/// Reference photos while the bridge moves.
private struct MovementCard: View {
    var departure: Bool
    @State private var page = 0
    @Environment(\.accessibilityReduceMotion) private var still
    private let timer = Timer.publish(every: 4.5, on: .main, in: .common).autoconnect()

    private var references: [(photo: String, label: String)] {
        departure
            ? [("departure-spotter-between-has-v1.webp", "L1 position"), ("departure-spotter-engine-has-v1.webp", "L2 position"), ("departure-spotter-box-v2.png", "Bridge returned to box")]
            : [("floor-level-lax-v2.webp", "Bridge floor height"), ("fuselage-gap-lax-v2.webp", "Maintain distance from the fuselage")]
    }

    var body: some View {
        TabView(selection: $page) {
            ForEach(references.indices, id: \.self) { index in
                VStack(spacing: 8) {
                    SiteImage(name: references[index].photo).clipShape(RoundedRectangle(cornerRadius: 12))
                    Text(references[index].label).font(.subheadline.bold()).foregroundColor(.navy)
                }
                .padding(.horizontal, 14).padding(.top, 14).padding(.bottom, 44).tag(index)
            }
        }
        .tabViewStyle(.page).indexViewStyle(.page(backgroundDisplayMode: .always)).frame(height: 380)
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .onReceive(timer) { _ in if !still { withAnimation { page = (page + 1) % references.count } } }
    }
}

// MARK: - Signature

private struct SignPanel: View {
    @ObservedObject var store: PBBStore
    var logic: PBBLogic
    var record: PBBRecord

    var body: some View {
        let final = logic.role == .driver && record.kind == "departure"
        VStack(alignment: .leading, spacing: 14) {
            Text(store.signHint && store.strokes.isEmpty ? "Please sign in the box first" : "Not signed yet")
                .font(.footnote.bold()).foregroundColor(.white).padding(.horizontal, 12).padding(.vertical, 6).background(Color.amber, in: Capsule())
            Text(final ? "Confirmation & signature" : "\(logic.role.title) signature").font(.title3.bold()).foregroundColor(.navy)
            Text((final ? "\(record.flightNo) · \(record.date) · " : "") + logic.context.employee.name).foregroundColor(.navy)
            if final {
                Toggle(isOn: $store.finalChecked) {
                    Text("I have completed all required checks and verified that the jet bridge has been safely detached, stowed, and secured in accordance with local procedures.").font(.subheadline)
                }
            }
            ZStack {
                RoundedRectangle(cornerRadius: 10).fill(store.strokes.isEmpty ? Color(hex: 0xFFF6E0) : Color.white)
                RoundedRectangle(cornerRadius: 10).stroke(Color(hex: 0xD97706), style: StrokeStyle(lineWidth: 2, dash: [6, 4]))
                if store.strokes.isEmpty { Text("Sign here").font(.title2.bold()).foregroundColor(.amber).accessibilityHidden(true) }
                Canvas { context, size in
                    for stroke in store.strokes where !stroke.isEmpty {
                        var path = Path()
                        path.addLines(stroke.map { CGPoint(x: $0.x * size.width, y: $0.y * size.height) })
                        context.stroke(path, with: .color(Color(hex: 0x173B62)), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
                    }
                }
                .allowsHitTesting(false)
                if !store.busy { SignaturePad(strokes: $store.strokes).accessibilityLabel("Handwritten signature") }
            }
            .aspectRatio(900 / 420, contentMode: .fit)
            HStack(spacing: 12) {
                Button("Clear") { store.strokes = [] }.buttonStyle(OutlineButton()).disabled(store.busy || store.strokes.isEmpty)
                Button("Submit") { Task { await store.sign() } }
                    .buttonStyle(FilledButton()).disabled(store.busy || final && !store.finalChecked)
            }
            Notice(text: store.feedback, error: store.feedbackIsError)
        }
        .card()
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Color(hex: 0xF0A31A), lineWidth: 2))
    }
}

/// Collects finger strokes as 0–1 points. The recognizer starts at once, so the page does not scroll while signing.
private struct SignaturePad: UIViewRepresentable {
    @Binding var strokes: [Stroke]

    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        let press = UILongPressGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.draw(_:)))
        press.minimumPressDuration = 0
        press.allowableMovement = .greatestFiniteMagnitude
        view.addGestureRecognizer(press)
        return view
    }
    func updateUIView(_ view: UIView, context: Context) { context.coordinator.pad = self }

    final class Coordinator: NSObject {
        var pad: SignaturePad
        init(_ pad: SignaturePad) { self.pad = pad }

        @objc func draw(_ press: UILongPressGestureRecognizer) {
            guard let view = press.view, view.bounds.width > 0, view.bounds.height > 0 else { return }
            let place = press.location(in: view)
            let point = CGPoint(x: min(1, max(0, place.x / view.bounds.width)), y: min(1, max(0, place.y / view.bounds.height)))
            switch press.state {
            case .began: pad.strokes.append([point])
            case .changed: if !pad.strokes.isEmpty { pad.strokes[pad.strokes.count - 1].append(point) }
            default: if let last = pad.strokes.last, last.count < 2 { pad.strokes.removeLast() }
            }
        }
    }
}

// MARK: - Reporting a NO

private struct NoReportSheet: View {
    @ObservedObject var store: PBBStore
    var report: PBBStore.NoReport
    @State private var picked: PhotosPickerItem?
    @State private var photo: UIImage?
    @State private var reason = ""
    @State private var message = "Photo and explanation are required."
    @State private var failed = false
    @State private var camera = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(report.item.text).font(.headline).foregroundColor(.navy)
                    if let photo { Image(uiImage: photo).resizable().scaledToFit().frame(maxHeight: 260).clipShape(RoundedRectangle(cornerRadius: 12)) }
                    HStack(spacing: 12) {
                        if Camera.available { Button { camera = true } label: { Label("Take photo", systemImage: "camera") }.buttonStyle(OutlineButton()) }
                        PhotosPicker(selection: $picked, matching: .images) { Label("Choose photo", systemImage: "photo") }.buttonStyle(OutlineButton())
                    }
                    Text("What is wrong?").font(.subheadline.bold()).foregroundColor(.navy)
                    TextField("Explain why you selected NO", text: $reason, axis: .vertical).lineLimit(3...8).padding(.vertical, 12).modifier(InputBox())
                    Notice(text: message, error: failed)
                    Button("Submit report") { Task { await submit() } }.buttonStyle(FilledButton()).disabled(store.busy)
                }
                .padding(20)
            }
            .background(PageBackground(picture: "PlatinumPage"))
            .navigationTitle("Report a problem").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { store.noReport = nil }.disabled(store.busy) } }
        }
        .interactiveDismissDisabled(store.busy)
        .fullScreenCover(isPresented: $camera) { Camera { image in if let image { photo = image }; camera = false }.ignoresSafeArea() }
        .onChange(of: picked) { item in
            Task {
                guard let data = try? await item?.loadTransferable(type: Data.self), let image = UIImage(data: data) else { return }
                photo = image
            }
        }
    }

    private func submit() async {
        failed = true
        let text = reason.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let photo, !text.isEmpty else { message = "Take a photo and explain why you selected NO."; return }
        guard let encoded = Photo.dataURL(photo, side: 1280, limit: 1_400_000) else { message = "Photo is too large. Choose a smaller image."; return }
        failed = false
        message = "Saving photo and reason…"
        if let problem = await store.submit(report, photo: encoded, reason: text) { failed = true; message = problem }
    }
}
