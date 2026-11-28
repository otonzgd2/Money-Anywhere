import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:money_anywhere/api.dart';
import 'package:money_anywhere/main.dart';

class _ProbeApi extends Api {
  _ProbeApi() : super(deviceId: 'device-test');

  int requests = 0;

  @override
  Future<Map<String, dynamic>> get(String path) async {
    expect(path, '/v1/health');
    if (++requests == 1) throw const ApiException(503, 'NOT_READY', 'busy');
    return {'status': 'ok', 'commit': 'test-commit'};
  }
}

void main() {
  testWidgets('shows API errors, retries, and navigates to a placeholder', (
    tester,
  ) async {
    await tester.pumpWidget(StarterApp(openApi: () async => _ProbeApi()));
    await tester.pumpAndSettle();
    expect(find.text('เชื่อมต่อ API ไม่ได้'), findsOneWidget);
    await tester.tap(find.text('ตรวจการเชื่อมต่อ'));
    await tester.pumpAndSettle();
    expect(find.text('เชื่อมต่อ API แล้ว · test-commit'), findsOneWidget);
    await tester.tap(find.widgetWithText(NavigationDestination, 'แผนของฉัน'));
    await tester.pumpAndSettle();
    expect(find.text('ยังไม่มีข้อมูล'), findsOneWidget);
    expect(find.text('เชื่อมต่อ API แล้ว · test-commit'), findsNothing);
  });
}
