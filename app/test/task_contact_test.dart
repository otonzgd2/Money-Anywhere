import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:money_anywhere/api.dart';
import 'package:money_anywhere/common.dart';
import 'package:money_anywhere/plan_contact_screen.dart';
import 'package:money_anywhere/opp_tab.dart';
import 'package:money_anywhere/task_screen.dart';
import 'package:money_anywhere/thang_rot_theme.dart';

const _baseUrl = 'http://localhost:8080/notebook';
const _seniorGuide =
    '/docs/sources/thai-senior-benefits-2026-11-27.html#item-1';
const _jobTitle = 'งานแพ็คของ รายวัน (กะเช้า & กะบ่าย #2 + งานเสริม)';
const _listingTitle = 'ผู้ช่วยร้านอาหาร พาร์ตไทม์';
const _demoPage = '$_baseUrl/docs/mockups/job-application.html';
final _detailsDemoUrl =
    '$_demoPage#title=${Uri.encodeComponent(_listingTitle)}';
const _jobUrl = 'https://careers.company.test/apply';
const _sourceUrl = 'https://www.jobthai.com/th/job/123?lang=th#apply';
const _alternateSourceUrl = 'http://www.jobbkk.com/jobs/detail/123';
const _bangkokInfo =
    'http://localhost:8080/docs/mockups/opportunity-info.html?id=job-1';

class _ContactApi extends Api {
  _ContactApi({
    required this.moneyPlan,
    this.jobUrl,
    this.sourceUrl,
    this.linkStatus,
    this.contacts = const [],
    this.hasSavedTask = true,
    this.listingMissing = false,
    this.mock = false,
    this.provider,
    this.category = 'job_part',
  }) : super(baseUrl: _baseUrl);

  final bool moneyPlan;
  final String? jobUrl;
  final String? sourceUrl;
  final String? linkStatus;
  final List<Map<String, dynamic>> contacts;
  final bool hasSavedTask;
  final bool listingMissing;
  final bool mock;
  final String? provider;
  final String category;
  int sourceReads = 0;
  final reports = <(String, Object?)>[];
  final taskRequests = <Object?>[];
  final taskEvents = <Object?>[];
  String? savedDistrict;
  int doneCount = 0;

  Map<String, dynamic> get task => {
    'id': 't1',
    'title': moneyPlan ? 'เบี้ยยังชีพผู้สูงอายุ' : _jobTitle,
    if (moneyPlan) 'moneyId': 'old_age' else 'opportunityId': 'job-1',
    'steps': [
      'เตรียมเอกสาร',
      if (taskRequests.isNotEmpty) ...['ติดต่อผู้ประกาศ', 'ติดตามผล'],
    ],
    'doneCount': doneCount,
    'districtCode': ?savedDistrict,
    'status': 'active',
  };

  @override
  Future<Map<String, bool>?> currentPurposes() async => {'core': true};

  @override
  Future<Map<String, dynamic>> get(String path) async {
    switch (Uri.parse(path).path) {
      case '/v1/tasks/t1':
        return task;
      case '/v1/tasks':
        return {
          'items': [if (hasSavedTask || taskRequests.isNotEmpty) task],
        };
      case '/v1/opportunities/job-1':
        sourceReads++;
        if (listingMissing) throw ApiException(404, 'NOT_FOUND', 'ไม่พบประกาศ');
        return {
          'title': _listingTitle,
          'category': category,
          if (sourceUrl != null) 'sourceUrl': sourceUrl,
          'contacts': contacts,
          'provenance': {
            'dataStatus': mock ? 'mock' : 'curated',
            'sourceUrl': jobUrl,
            'provider': provider,
            'linkStatus': ?linkStatus,
          },
        };
      case '/v1/money/old_age':
        return {
          'title': 'เบี้ยยังชีพผู้สูงอายุ',
          'status': 'likely',
          'amount': {'value': 600},
          'documents': [
            {'text': 'บัตรประจำตัว', 'ready': false},
          ],
          'channels': [
            {'title': 'สำนักงานเขตตามทะเบียนบ้าน', 'kind': 'office'},
          ],
          'contactGuide': _seniorGuide,
        };
      default:
        throw StateError('Unexpected path $path');
    }
  }

  @override
  Future<Map<String, dynamic>> post(
    String path, [
    Object? body,
    Map<String, String>? headers,
  ]) async {
    if (path == '/v1/tasks') {
      if (taskRequests.isEmpty) {
        savedDistrict = (body as Map)['districtCode'] as String?;
      }
      taskRequests.add(body);
      return task;
    }
    if (path == '/v1/tasks/t1/events') {
      taskEvents.add(body);
      doneCount++;
      return task;
    }
    if (path != '/v1/opportunities/job-1/reports') {
      throw StateError('Unexpected path $path');
    }
    reports.add((path, body));
    return {};
  }
}

void main() {
  Future<_ContactApi> openContact(
    WidgetTester tester, {
    required bool moneyPlan,
    String? jobUrl,
    bool listingMissing = false,
    bool mock = false,
    double textScale = 1,
  }) async {
    final api = _ContactApi(
      moneyPlan: moneyPlan,
      jobUrl: jobUrl,
      listingMissing: listingMissing,
      mock: mock,
    );
    addTearDown(api.close);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpWidget(
      MaterialApp(
        theme: thangRotTheme(),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context)
              .copyWith(textScaler: TextScaler.linear(textScale)),
          child: child!,
        ),
        home: TaskScreen(
          app: AppState(api)..startupDemoEnabled = true,
          taskId: 't1',
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('ข้อมูลติดต่อ'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('ข้อมูลติดต่อ'));
    await tester.pumpAndSettle();
    return api;
  }

  Future<void> returnFromBrowser(WidgetTester tester) async {
    for (final state in [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
    await tester.pumpAndSettle();
  }

  List<String> recordLinks({bool Function(String)? launch}) {
    const launcher = MethodChannel('plugins.flutter.io/url_launcher');
    final messenger =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    final opened = <String>[];
    messenger.setMockMethodCallHandler(launcher, (call) async {
      expect(call.method, 'launch');
      final url = (call.arguments as Map)['url'] as String;
      opened.add(url);
      return launch?.call(url) ?? true;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(launcher, null));
    return opened;
  }

  Future<void> openDetails(
    WidgetTester tester,
    _ContactApi api, {
    bool demoEnabled = false,
    String? districtCode,
  }) async {
    addTearDown(api.close);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpWidget(
      MaterialApp(
        home: OppScreen(
          app: AppState(api)..startupDemoEnabled = demoEnabled,
          opportunityId: 'job-1',
          districtCode: districtCode,
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> tapJobDetails(WidgetTester tester) async {
    await tester.tap(find.text('รายละเอียดงาน'));
    await tester.pumpAndSettle();
  }

  for (final (label, source) in [
    ('missing URL', null),
    ('preview URL', _bangkokInfo),
    ('example domain', 'https://jobs.example.org/apply'),
    ('reserved demo domain', 'https://jobs.invalid/apply'),
    ('unsupported scheme', 'mailto:jobs@company.com'),
  ]) {
    testWidgets('job details opens the DEMO form for a $label in Demo', (
      tester,
    ) async {
      final opened = recordLinks();
      await openDetails(
        tester,
        _ContactApi(moneyPlan: false, jobUrl: source),
        demoEnabled: true,
      );
      await tester.tap(find.text('ดูรายละเอียดงานตัวอย่าง'));
      await tester.pumpAndSettle();
      expect(opened, [_detailsDemoUrl]);
      await returnFromBrowser(tester);
      expect(find.text('กลับมาแล้ว 👋'), findsNothing);
    });
  }

  for (final source in [null, 'mailto:jobs@company.com', _demoPage]) {
    testWidgets('user job detail shows unavailable for source $source', (
      tester,
    ) async {
      final opened = recordLinks();
      await openDetails(tester, _ContactApi(moneyPlan: false, jobUrl: source));
      expect(find.text('ลิงก์ประกาศต้นทางยังไม่พร้อมใช้งาน'), findsOneWidget);
      expect(find.text('รายละเอียดงาน'), findsNothing);
      expect(find.text('ดูรายละเอียดงานตัวอย่าง'), findsNothing);
      expect(opened, isEmpty);
    });
  }

  testWidgets(
    'a broken job link stays closed while other contacts and reporting still work',
    (tester) async {
      final opened = recordLinks();
      final api = _ContactApi(
        moneyPlan: false,
        sourceUrl: _sourceUrl,
        jobUrl: _sourceUrl,
        linkStatus: 'broken',
        contacts: [
          {'label': 'ประกาศเดิม', 'type': 'website', 'destination': _sourceUrl},
          {
            'label': 'เว็บไซต์ผู้ประกาศ',
            'type': 'website',
            'destination': _alternateSourceUrl,
          },
        ],
      );
      await openDetails(tester, api, demoEnabled: true);
      expect(find.text('ลิงก์ประกาศต้นทางใช้งานไม่ได้'), findsOneWidget);
      expect(find.text('รายละเอียดงาน'), findsNothing);
      expect(find.text('ดูรายละเอียดงานตัวอย่าง'), findsNothing);
      final contacts = find.widgetWithText(TextButton, 'เปิดเว็บไซต์');
      await tester.scrollUntilVisible(contacts, 160);
      expect(contacts, findsOneWidget);
      await tester.tap(contacts);
      await tester.pumpAndSettle();
      expect(opened, [_alternateSourceUrl]);
      final report = find.widgetWithText(TextButton, 'รายงานประกาศนี้');
      await tester.ensureVisible(report);
      await tester.tap(report);
      await tester.pumpAndSettle();
      await tester.tap(find.text('ข้อมูลผิด'));
      await tester.pumpAndSettle();
      expect(api.reports.single.$2, {'reason': 'wrong_info'});
    },
  );

  for (final category in ['job_part', 'grant']) {
    testWidgets(
      'Bangkok demo $category removes the preview and keeps report and save',
      (tester) async {
        final api = _ContactApi(
          moneyPlan: false,
          jobUrl: _bangkokInfo,
          hasSavedTask: false,
          mock: true,
          provider: 'mock_bangkok_catalogue',
          category: category,
        );
        await openDetails(tester, api, demoEnabled: true);

        final report = find.widgetWithText(TextButton, 'รายงานประกาศนี้');
        await tester.ensureVisible(report);
        expect(find.text('ดูข้อมูลจำลอง'), findsNothing);
        final save = find.widgetWithText(FilledButton, 'บันทึกไว้ในแผนของฉัน');
        expect(tester.widget<FilledButton>(save).onPressed, isNotNull);
        await tester.tap(report);
        await tester.pumpAndSettle();
        await tester.tap(find.text('ข้อมูลผิด'));
        await tester.pumpAndSettle();
        expect(api.reports, hasLength(1));
        final (path, body) = api.reports.single;
        expect(path, '/v1/opportunities/job-1/reports');
        expect(body, {'reason': 'wrong_info'});
      },
    );
  }

  for (final (label, source, nested, destination) in [
    ('sourceUrl first', _sourceUrl, _alternateSourceUrl, _sourceUrl),
    ('provenance.sourceUrl', null, _sourceUrl, _sourceUrl),
    ('provenance after the preview URL', _bangkokInfo, _sourceUrl, _sourceUrl),
  ]) {
    testWidgets('job details launches $label even for mock data', (
      tester,
    ) async {
      final opened = recordLinks();
      await openDetails(
        tester,
        _ContactApi(
          moneyPlan: false,
          sourceUrl: source,
          jobUrl: nested,
          mock: true,
        ),
        demoEnabled: true,
      );
      await tapJobDetails(tester);
      expect(opened, [destination]);
      await returnFromBrowser(tester);
      expect(find.text('กลับมาแล้ว 👋'), findsOneWidget);
      await tester.tap(find.text('ไม่ต้องบันทึก'));
      await tester.pumpAndSettle();
    });
  }

  testWidgets(
    'a mock listing linking to the sample form uses the labelled Demo action without an apply prompt',
    (tester) async {
      final opened = recordLinks();
      await openDetails(
        tester,
        _ContactApi(moneyPlan: false, jobUrl: _demoPage, mock: true),
        demoEnabled: true,
      );
      expect(find.text('DEMO / MOCK'), findsOneWidget);
      await tester.tap(find.text('ดูรายละเอียดงานตัวอย่าง'));
      await tester.pumpAndSettle();
      await returnFromBrowser(tester);
      expect(opened, [_detailsDemoUrl]);
      expect(find.text('กลับมาแล้ว 👋'), findsNothing);
    },
  );

  for (final (answer, steps) in [
    ('ยังไม่ได้ยื่น แต่สนใจ', 0),
    ('✓ ยื่น/สมัครแล้ว', 2),
  ]) {
    testWidgets(
      'browser return "$answer" saves the detail district and reuses the plan',
      (tester) async {
        final opened = recordLinks();
        final api = _ContactApi(
          moneyPlan: false,
          jobUrl: _sourceUrl,
          hasSavedTask: false,
        );
        await openDetails(tester, api, districtCode: '1047');
        for (var attempt = 0; attempt < 2; attempt++) {
          await tapJobDetails(tester);
          await returnFromBrowser(tester);
          await tester.tap(find.text(answer));
          await tester.pumpAndSettle();
          expect(api.taskRequests.last, {
            'opportunityId': 'job-1',
            'districtCode': '1047',
          });
          expect(api.task['doneCount'], steps);
        }
        expect(opened, [_sourceUrl, _sourceUrl]);
        expect(api.taskRequests, hasLength(2));
        expect(api.taskEvents, List.filled(steps, {'type': 'complete_step'}));
        expect((await api.get('/v1/tasks'))['items'], [
          containsPair('id', 't1'),
        ]);
      },
    );
  }

  testWidgets('AC-11 a mock job opens its sample only after the user taps', (
    tester,
  ) async {
    final opened = recordLinks();
    final api = await openContact(tester, moneyPlan: false, mock: true);
    expect(opened, isEmpty);
    final sheet = find.byType(PlanContactScreen);
    for (final label in [_listingTitle, 'พาร์ตไทม์', 'DEMO / MOCK']) {
      expect(
        find.descendant(of: sheet, matching: find.text(label)),
        findsOneWidget,
      );
    }
    await tester.tap(find.text('ดูรายละเอียดงานตัวอย่าง'));
    await tester.pumpAndSettle();
    expect(opened, [_detailsDemoUrl]);
    await returnFromBrowser(tester);
    expect(find.text('กลับมาแล้ว 👋'), findsNothing);
    await tester.tap(find.byType(CloseButton));
    await tester.pumpAndSettle();
    expect(find.text('ทำแล้ว 0 จาก 1 ขั้น'), findsOneWidget);
    expect(
      tester
          .widget<OutlinedButton>(
            find.widgetWithText(OutlinedButton, 'ข้อมูลติดต่อ'),
          )
          .focusNode
          ?.hasFocus,
      isTrue,
    );
    expect(api.sourceReads, 1);
  });

  testWidgets(
    'AC-12 a deleted source keeps the saved plan and shows a distinct empty state',
    (tester) async {
      final opened = recordLinks();
      await openContact(tester, moneyPlan: false, listingMissing: true);
      expect(opened, isEmpty);
      expect(
        find.descendant(
          of: find.byType(PlanContactScreen),
          matching: find.text(_jobTitle),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byType(PlanContactScreen),
          matching: find.text('ไม่พบประกาศหรือข้อมูลต้นทางแล้ว'),
        ),
        findsOneWidget,
      );
      expect(find.text('ยังไม่มีช่องทางติดต่อที่ตรวจสอบได้'), findsOneWidget);
      expect(find.text('ดูรายละเอียดงานตัวอย่าง'), findsNothing);
    },
  );

  testWidgets(
    'a real plan uses the supplied source link with no apply prompt on return',
    (tester) async {
      final opened = recordLinks();
      await openContact(tester, moneyPlan: false, jobUrl: _jobUrl);
      expect(opened, isEmpty);
      await tester.tap(find.text('เปิดเว็บไซต์'));
      await tester.pumpAndSettle();
      expect(opened, [_jobUrl]);
      await returnFromBrowser(tester);
      expect(find.text('กลับมาแล้ว 👋'), findsNothing);
    },
  );

  testWidgets(
    'a benefit plan keeps documents, contact guide and the original claim route',
    (tester) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final opened = recordLinks();
      await openContact(tester, moneyPlan: true, textScale: 1.5);
      expect(find.byType(PlanContactScreen), findsOneWidget);
      expect(find.text('สำนักงานเขตตามทะเบียนบ้าน'), findsOneWidget);
      final sheetScroll = find.descendant(
        of: find.byType(PlanContactScreen),
        matching: find.byType(Scrollable),
      );
      final document = find.text('• บัตรประจำตัว');
      await tester.scrollUntilVisible(
        document.hitTestable(),
        200,
        scrollable: sheetScroll,
      );
      expect(document.hitTestable(), findsOneWidget);
      expect(opened, isEmpty);
      await tester.ensureVisible(find.text('อ่านคู่มือติดต่อหน่วยงาน'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('อ่านคู่มือติดต่อหน่วยงาน'));
      await tester.pumpAndSettle();
      expect(opened, ['$_baseUrl$_seniorGuide']);
      await returnFromBrowser(tester);
      expect(find.text('กลับมาแล้ว 👋'), findsNothing);
      await tester.ensureVisible(find.text('ดูวิธียื่นและติดตามผล'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('ดูวิธียื่นและติดตามผล'));
      await tester.pumpAndSettle();
      expect(find.text('เส้นทางรับเงิน'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
