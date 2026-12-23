import SwiftUI

struct HomeView: View {
    @EnvironmentObject private var session: Session
    @Binding var tab: AppTab

    private var greeting: String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/Los_Angeles")!
        let hour = calendar.component(.hour, from: Date()), name = session.profile?.shortName ?? ""
        return name.isEmpty ? "Welcome" : "Good \(hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening"), \(name)"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                HStack {
                    Image("Logo").resizable().scaledToFit().frame(width: 92).accessibilityLabel("Hallmark Aviation Services")
                    Spacer()
                    WorkspaceMenu()
                    Button { tab = .profile } label: { Avatar(profile: session.profile, size: 46) }.accessibilityLabel("Open profile")
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text(greeting).font(.title.bold()).foregroundColor(.navy)
                    Text("Let’s get started").foregroundColor(.navy)
                }
                if !session.profileError.isEmpty { LoadProblem(text: session.profileError) { Task { await session.loadProfile() } } }
                if session.profileReply?.state == "external" { Notice(text: "External employee account. Please use has-station.com in your browser.").card() }
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible())], spacing: 14) {
                    if session.canUsePBB { tile("Jet Bridge", "airplane.arrival", .pbb, primary: true) }
                    if session.report?.canEpn == true { tile("Emergency contacts", "light.beacon.max.fill", .epn, tint: .bad) }
                    if session.report?.canChecklist == true { tile("Checklist", "checklist", .checklist) }
                    tile("Profile", "person.crop.circle", .profile)
                }
            }
            .padding(20)
        }
        .refreshable { await session.loadProfile() }
        .background(alignment: .bottom) {
            SiteImage(name: "hero-globe-north-america-mobile-v1.webp", folder: "/assets/").frame(maxWidth: .infinity).opacity(0.9)
                .mask(LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .center)).accessibilityHidden(true)
        }
        .background(PageBackground())
    }

    private func tile(_ title: String, _ icon: String, _ target: AppTab, primary: Bool = false, tint: Color = .brand) -> some View {
        Button { tab = target } label: {
            VStack(spacing: 12) {
                Image(systemName: icon).font(.system(size: 30)).foregroundColor(primary ? .white : tint)
                Text(title).font(.headline).foregroundColor(primary ? .white : .navy).multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity, minHeight: 122)
            .background(
                LinearGradient(colors: primary ? [Color(hex: 0x55BDEB), Color(hex: 0x0B7FD6)] : [.white, Color(hex: 0xEEF5FE)], startPoint: .topLeading, endPoint: .bottomTrailing),
                in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .shadow(color: Color.navy.opacity(0.08), radius: 10, y: 4)
        }
        .buttonStyle(.plain)
    }
}

/// Chooses the account that Emergency contacts and Checklist show.
struct WorkspaceMenu: View {
    @EnvironmentObject private var session: Session
    var body: some View {
        if let current = session.workspace {
            if session.workspaces.count > 1 {
                Menu {
                    ForEach(session.workspaces, id: \.self) { option in
                        Button { Task { await session.choose(option) } } label: {
                            if option == current { Label(option.label, systemImage: "checkmark") } else { Text(option.label) }
                        }
                    }
                } label: {
                    HStack(spacing: 4) { Text(current.label); Image(systemName: "chevron.down").font(.caption2) }.font(.subheadline.weight(.semibold)).frame(minHeight: 44)
                }
                .accessibilityLabel("Switch account, \(current.label)")
            } else { Text(current.label).font(.subheadline).foregroundColor(.navy) }
        }
    }
}
