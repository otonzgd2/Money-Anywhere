import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:money_anywhere/api.dart';
import 'package:money_anywhere/common.dart';
import 'package:money_anywhere/me_tab.dart';

class _RealHttp extends HttpOverrides {}

const origin = String.fromEnvironment('T01_HTTP_URL');
const suffixes = [
  'thang-rot-onboarding', 'gov-prefill-chat', 'gov-prefill-selection', 'dmytax',
];

Future<void> inspectScopes(Directory data, Future<void> Function(Api) inspect) async {
  final primary = Api(baseUrl: origin, storageDirectory: data);
  final probes = [primary, for (final suffix in suffixes) primary.forDemo(suffix)];
  try {
    for (final probe in probes) {
      await inspect(probe).timeout(const Duration(seconds: 5));
    }
  } finally {
    for (final probe in probes) {
      probe.close();
    }
  }
}

Future<void> waitFor(WidgetTester tester, bool Function() done) async {
  for (var attempt = 0; attempt < 80; attempt++) {
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 35)));
    await tester.pump(const Duration(milliseconds: 70));
    if (done()) return;
  }
  fail('Widget did not reach the expected state');
}

void main() {
  testWidgets('T01-15 account UI exports and deletes five scopes over HTTP', (tester) async {
    await HttpOverrides.runWithHttpOverrides(() async {
      expect(origin, startsWith('http://127.0.0.1:'));
      final data = Directory.systemTemp.createTempSync('t01-device-');
      final api = Api(baseUrl: origin, storageDirectory: data);
      final clients = [api, for (final suffix in suffixes) api.forDemo(suffix)];
      addTearDown(() {
        for (final client in clients) {
          client.close();
        }
        data.deleteSync(recursive: true);
      });
      api.saveOnboardingChoices('ynyn');
      api.setOnboardingSummaryPending(false);
      await tester.runAsync(() async {
        for (var i = 0; i < clients.length; i++) {
          final client = clients[i];
          await client.setConsent({'ai': i == 0});
          await client.put('/v1/me/profile', {'displayName': 'T01 widget scope $i'});
          await client.patch('/v1/me/facts', {'govPension': i != 0, 'unpaidDays': i});
          await client.post('/v1/tasks', {'moneyId': 'tax_refund'});
          await client.post('/v1/me/memory', {'text': 'T01 widget marker $i'});
          await client.patch('/v1/me/settings', {'largeText': true});
          final current = await client.get('/v1/me/export');
          expect(current['memory'].single['text'], 'T01 widget marker $i');
          expect(current['consents'], hasLength(1));
          expect(current['tasks'], hasLength(1));
          expect(current['settings']['largeText'], isTrue);
        }
      });

      tester.view.physicalSize = const Size(800, 2200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final app = AppState(api);
      app.goTab(AppTab.account);
      await tester.pumpWidget(MaterialApp(home: MeTab(app: app)));
      final privacy = find.text('ความเป็นส่วนตัวและความยินยอม');
      await waitFor(tester, () => privacy.hitTestable().evaluate().isNotEmpty);
      await tester.tap(privacy);
      await tester.pumpAndSettle();
      await tester.tap(find.text('ดูข้อมูลที่เก็บไว้'));
      final stored = find.textContaining('govPension=false');
      await waitFor(tester, () => stored.evaluate().isNotEmpty);
      expect(stored, findsOneWidget);
      expect(find.textContaining('unpaidDays=0'), findsOneWidget);
      expect(find.textContaining('แผน: 1 รายการ'), findsOneWidget);
      expect(find.textContaining('AI จำไว้: 1 รายการ'), findsOneWidget);
      expect(find.textContaining('ความยินยอม: 1 ครั้ง'), findsOneWidget);
      await tester.tap(find.text('ปิด'));
      await tester.pumpAndSettle();
      await tester.pageBack();
      await tester.pumpAndSettle();
      print('T01-15 export dialog rendered primary counts and false/0');

      final deleteRow = find.text('ลบข้อมูลทั้งหมด');
      if (deleteRow.hitTestable().evaluate().isEmpty) {
        await tester.scrollUntilVisible(deleteRow, 450, scrollable: find.byType(Scrollable).last);
      }
      await tester.tap(deleteRow);
      await tester.pumpAndSettle();
      expect(find.text('ลบข้อมูลทั้งหมด?'), findsOneWidget);
      await tester.tap(find.text('ยกเลิก'));
      await tester.pumpAndSettle();
      expect(app.dataCleared.value, 0);
      expect(api.onboardingChoices, 'ynyn');
      await tester.runAsync(() => inspectScopes(data, (probe) async {
        expect((await probe.get('/v1/me/export'))['tasks'], hasLength(1));
      }));
      print('T01-15 cancelled confirmation left all five scopes populated');

      await tester.tap(deleteRow);
      await tester.pumpAndSettle();
      await tester.tap(find.text('ลบข้อมูล'));
      await waitFor(tester, () => app.dataCleared.value == 1);
      expect(find.text('ลบข้อมูลและถอนความยินยอมแล้ว'), findsOneWidget);
      expect(app.tab.value, AppTab.home);
      expect(api.onboardingChoices, '');
      await waitFor(tester, () => find.text('เชื่อมแล้ว 0 จาก 4 บริการ').evaluate().isNotEmpty);
      final reopened = Api(baseUrl: origin, storageDirectory: data);
      addTearDown(reopened.close);
      expect(reopened.deviceId, api.deviceId);
      expect(reopened.onboardingChoices, '');
      await tester.runAsync(() => inspectScopes(data, (probe) async {
        final checkout = await probe.get('/v1/me/export');
        for (final field in ['tasks', 'memory', 'consents', 'facts', 'profile']) {
          expect(checkout[field], isEmpty, reason: field);
        }
        expect(checkout['settings']['largeText'], isFalse);
        expect((await probe.get('/v1/me/consents'))['needsRenewal'], isTrue);
      }));
      // MeTab refreshes after deletion; drain its asynchronous reads before disposal.
      for (var i = 0; i < 10; i++) {
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 35)));
        await tester.pump(const Duration(milliseconds: 70));
      }
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(seconds: 45));
      print('T01-15 confirmed in Flutter UI, five exports empty and onboarding choices cleared on a fresh API instance');
    }, _RealHttp());
  });
}
