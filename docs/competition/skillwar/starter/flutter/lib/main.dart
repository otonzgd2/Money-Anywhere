import 'package:material_ui/material_ui.dart';

import 'api.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(StarterApp(openApi: Api.open));
}

class StarterApp extends StatelessWidget {
  const StarterApp({super.key, required this.openApi});

  final Future<Api> Function() openApi;

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'ทางรอด',
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF0B4FD6)),
      scaffoldBackgroundColor: const Color(0xFFF4F7FC),
    ),
    home: StarterShell(openApi: openApi),
  );
}

enum StarterTab {
  home('หน้าแรก', Icons.home_outlined),
  opportunities('โอกาส', Icons.auto_awesome_outlined),
  plans('แผนของฉัน', Icons.assignment_outlined),
  account('บัญชี', Icons.account_circle_outlined);

  const StarterTab(this.label, this.icon);

  final String label;
  final IconData icon;
}

class StarterShell extends StatefulWidget {
  const StarterShell({super.key, required this.openApi});

  final Future<Api> Function() openApi;

  @override
  State<StarterShell> createState() => _StarterShellState();
}

class _StarterShellState extends State<StarterShell> {
  StarterTab _tab = StarterTab.home;
  Api? _api;
  late Future<String> _health;

  @override
  void initState() {
    super.initState();
    _health = _checkHealth();
  }

  Future<String> _checkHealth() async {
    final api = _api ?? await widget.openApi();
    if (!mounted) {
      api.close();
      return '';
    }
    _api = api;
    final result = await api.get('/v1/health');
    if (result['status'] != 'ok') {
      throw const ApiException(200, 'NOT_READY', 'API ยังไม่พร้อม');
    }
    return switch (result['commit']) {
      final String commit when commit.isNotEmpty =>
        'เชื่อมต่อ API แล้ว · $commit',
      _ => 'เชื่อมต่อ API แล้ว',
    };
  }

  @override
  void dispose() {
    _api?.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('ทางรอด')),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(_tab.label, style: Theme.of(context).textTheme.headlineSmall),
          if (_tab == StarterTab.home)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: FutureBuilder<String>(
                  future: _health,
                  builder: (context, snapshot) {
                    final checking =
                        snapshot.connectionState != ConnectionState.done;
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          checking
                              ? 'กำลังตรวจ API'
                              : snapshot.hasError
                              ? 'เชื่อมต่อ API ไม่ได้'
                              : snapshot.requireData,
                        ),
                        const SizedBox(height: 8),
                        Text(_api?.baseUrl.origin ?? apiBaseUrl),
                        const SizedBox(height: 12),
                        OutlinedButton(
                          onPressed: checking
                              ? null
                              : () => setState(() {
                                  _health = _checkHealth();
                                }),
                          child: const Text('ตรวจการเชื่อมต่อ'),
                        ),
                      ],
                    );
                  },
                ),
              ),
            )
          else
            const Text('ยังไม่มีข้อมูล'),
        ],
      ),
    ),
    bottomNavigationBar: NavigationBar(
      selectedIndex: _tab.index,
      onDestinationSelected: (value) =>
          setState(() => _tab = StarterTab.values[value]),
      destinations: [
        for (final tab in StarterTab.values)
          NavigationDestination(icon: Icon(tab.icon), label: tab.label),
      ],
    ),
  );
}
