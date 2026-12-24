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

    /// After sign-in: asks once (iOS shows its question only the first time), then registers.
    func start() async {
        #if DEBUG
        if Demo.screen != nil { return }
        #endif
        signedIn = true
        guard wanted else { await refresh(); return }
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
        await refresh()
        if allowed == true { UIApplication.shared.registerForRemoteNotifications() }
        if token != nil { await send() }
    }

    func refresh() async {
        let status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        allowed = status == .authorized || status == .provisional
    }

    func turn(_ on: Bool) async {
        wanted = on
        if on {
            await start()
            if allowed == false, let settings = URL(string: UIApplication.openSettingsURLString) { await UIApplication.shared.open(settings) }
        } else { await stop() }
    }

    /// Before sign-out, so the next person on this iPhone does not get these messages.
    func stop() async {
        do { _ = try await API.shared.data("/notification-api/device", body: ["deviceId": device, "enabled": false]); problem = "" }
        catch { problem = error.localizedDescription }
    }

    func signedOut() { signedIn = false }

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

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        // The app draws its own bar (GlassTabBar); without this the system bar can flash when the pages change.
        UITabBar.appearance().isHidden = true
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
