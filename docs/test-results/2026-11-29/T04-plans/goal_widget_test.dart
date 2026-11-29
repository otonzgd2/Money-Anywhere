import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:money_anywhere/api.dart';
import 'package:money_anywhere/common.dart';
import 'package:money_anywhere/income_plan_screen.dart';

class _GoalApi extends Api {
  _GoalApi(this.captured);

  final Map<String, dynamic> captured;

  @override
  Future<Map<String, dynamic>> get(String path) async {
    if (path == '/v1/me/profile') return {'incomeGoalPerMonth': 3000};
    if (path == '/v1/plans/goal?target=3000') {
      return {'target': 3000, 'total': [0, 0], 'gap': 3000, 'reach': 'short'};
    }
    expect(path, '/v1/plans/goal?target=5000');
    return captured;
  }
}

void main() {
  testWidgets('shows the low-end gap when the high-end estimate can reach the goal', (
    tester,
  ) async {
    final payload = jsonDecode(File('t04-goal-5000.json').readAsStringSync())
        as Map<String, dynamic>;
    expect(payload['gap'], 2000);
    expect(payload['reach'], 'maybe');
    final api = _GoalApi(payload);
    addTearDown(api.close);
    await tester.binding.setSurfaceSize(const Size(480, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(MaterialApp(home: IncomePlanScreen(app: AppState(api))));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), '5000');
    await tester.tap(find.text('วางแผน'));
    await tester.pumpAndSettle();

    expect(find.textContaining('ถ้าได้ช่วงบน'), findsOneWidget);
    expect(find.textContaining('20 กล่อง/สัปดาห์'), findsOneWidget);
    expect(find.textContaining('2,000'), findsOneWidget,
        reason: 'The captured backend response supplies a lower-end gap of 2,000 baht.');
  });
}
