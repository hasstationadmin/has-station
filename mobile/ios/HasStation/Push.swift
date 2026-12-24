import SwiftUI
import UserNotifications

/// iPhone notifications. iOS gives the app a device token; the server keeps it for the signed-in person
/// (`/notification-api/device`) and sends through Apple.
@MainActor
final class Push: NSObject, ObservableObject {
    static let shared = Push()
    @Published private(set) var allowed: Bool?
    @Published var problem = ""
    /// The website page a tapped notification points to.
    @Published var tapped: String?
    private var token: String?
    private var signedIn = false

    /// Off only when this person turned the switch off in the app.
    var wanted: Bool {
        get { !UserDefaults.standard.bool(forKey: "push-off") }
        set { UserDefaults.standard.set(!newValue, forKey: "push-off"); objectWillChange.send() }
    }
    var isOn: Bool { wanted && allowed == true }

    private var device: String {
        if let saved = UserDefaults.standard.string(forKey: "push-device") { return saved }
        let made = UUID().uuidString.lowercased()
        UserDefaults.standard.set(made, forKey: "push-device")
        return made
    }

    /// The question shown after sign-in.
    @Published var asking = false
    private var lastAsked: Date? {
        get { UserDefaults.standard.object(forKey: "push-asked") as? Date }
        set { UserDefaults.standard.set(newValue, forKey: "push-asked") }
    }

    /// After sign-in: registers this iPhone, or asks when notifications are off. "Not Now" is respected for a week.
    func start() async {
        #if DEBUG
        if Demo.screen != nil { return }
        #endif
        signedIn = true
        await refresh()
        if isOn { await register() }
        else if signedIn, lastAsked.map({ Date().timeIntervalSince($0) > 7 * 86400 }) ?? true { asking = true }
    }

    func notNow() {
        lastAsked = Date()
        asking = false
    }

    /// The next sign-in after signing out asks again, as it can be another person.
    func askNextTime() { lastAsked = nil }

    /// Back in the app, for example from iPhone Settings after allowing notifications there.
    func resumed() async {
        guard signedIn, allowed == false else { return }
        await refresh()
        if isOn { asking = false; await register() }
    }

    private func register() async {
        UIApplication.shared.registerForRemoteNotifications()
        if token != nil { await send() }
    }

    func refresh() async {
        let status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        allowed = status == .authorized || status == .provisional
    }

    func turn(_ on: Bool) async {
        wanted = on
        notNow()
        guard on else { return await stop() }
        // iOS shows its own question only once. After a "Don't Allow" the switch in iPhone Settings is the only way.
        let refused = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .denied
        if refused { if let settings = URL(string: UIApplication.openSettingsURLString) { await UIApplication.shared.open(settings) } }
        else { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) }
        await refresh()
        if isOn { await register() }
    }

    /// Before sign-out, so the next person on this iPhone does not get these messages.
    func stop() async {
        do { _ = try await API.shared.data("/notification-api/device", body: ["deviceId": device, "enabled": false]); problem = "" }
        catch { problem = error.localizedDescription }
    }

    func signedOut() { signedIn = false; asking = false }

    func received(_ data: Data) async {
        token = data.map { String(format: "%02x", $0) }.joined()
        await send()
    }

    private func send() async {
        guard signedIn, wanted, let token else { return }
        do { _ = try await API.shared.data("/notification-api/device", body: ["deviceId": device, "apnsToken": token, "platform": "ios-app"]); problem = "" }
        catch { problem = error.localizedDescription }
    }
}

/// Asks after sign-in whether this person wants notifications on this iPhone.
struct NotificationQuestion: View {
    @ObservedObject private var push = Push.shared
    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "bell.badge.fill").font(.system(size: 46)).foregroundColor(.navy).padding(.top, 34).accessibilityHidden(true)
            Text("Turn on notifications?").font(.title2.bold()).foregroundColor(.navy)
            VStack(alignment: .leading, spacing: 12) {
                reason("A Jet Bridge checklist is missing a signature", icon: "signature")
                reason("A request needs your action", icon: "tray.full")
                reason("Reminders and announcements", icon: "megaphone")
            }
            .font(.subheadline).foregroundColor(.navy).frame(maxWidth: .infinity, alignment: .leading).card()
            Spacer(minLength: 0)
            Button("Turn on notifications") { Task { await push.turn(true) } }.buttonStyle(FilledButton())
            Button("Not Now") { push.notNow() }.font(.headline).foregroundColor(.navy).frame(minHeight: 44)
            Text("You can change this in your profile at any time.").font(.footnote).foregroundColor(.muted)
        }
        .multilineTextAlignment(.center)
        .padding(20)
        .background(PageBackground())
        .interactiveDismissDisabled()
    }

    private func reason(_ text: String, icon: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon).frame(width: 26).accessibilityHidden(true)
            Text(text).multilineTextAlignment(.leading)
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        UINavigationBar.appearance().largeTitleTextAttributes = [.foregroundColor: UIColor(Color.navy)]
        UINavigationBar.appearance().titleTextAttributes = [.foregroundColor: UIColor(Color.navy)]
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { await Push.shared.received(deviceToken) }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        let text = error.localizedDescription
        Task { @MainActor in Push.shared.problem = text }
    }

    /// Shown as a banner even while the app is open.
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        let url = response.notification.request.content.userInfo["url"] as? String ?? "/home"
        Task { @MainActor in Push.shared.tapped = url }
        completionHandler()
    }
}
