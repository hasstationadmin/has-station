import SwiftUI

/// The PBB dashboard's totals and calendar of the chosen account on Home, one whole month at a time.
struct HomeCoverage: View {
    var scope: Workspace
    @Environment(\.tabShown) private var shown
    @State private var month = ReportStore.thisMonth
    @State private var reply = JSON()
    /// What `reply` holds, and when it came.
    @State private var loaded = ""
    @State private var loadedAt = Date.distantPast
    @State private var problem = ""
    @State private var day: PickedDay?

    private var key: String { scope.label + "|" + month }

    var body: some View {
        let ready = loaded == key
        Group {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            else {
                CoverageCalendar(reply: ready ? reply : JSON(), today: reply.drivers.today.text.isEmpty ? Period.today : reply.drivers.today.text, period: .month(month), month: $month) { if ready { day = PickedDay(date: $0) } }
                    .overlay(alignment: .center) { if !ready { ProgressView() } }
            }
        }
        // New numbers when the person comes back to Home, but not at every tap on a tab.
        .task(id: key + "|\(shown)") { if shown, loaded != key || Date().timeIntervalSince(loadedAt) > 60 { await load() } }
        .sheet(item: $day) { picked in
            NavigationStack { DayFlightsView(station: scope.station, account: scope.account, date: picked.date, data: reply) { await load(); return reply } }
        }
    }

    private func load() async {
        let wanted = key, dates = Period.month(month)
        do {
            let latest = try await API.shared.load("/has-pbb-api/dashboard?start=\(dates.start)&end=\(dates.end)&station=\(scope.station)&account=\(scope.account)")
            guard !Task.isCancelled, wanted == key else { return }
            reply = latest
            loaded = wanted
            loadedAt = Date()
            problem = ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}
