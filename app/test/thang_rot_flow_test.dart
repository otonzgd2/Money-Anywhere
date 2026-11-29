import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:money_anywhere/api.dart';
import 'package:money_anywhere/common.dart';
import 'package:money_anywhere/main.dart';
import 'package:money_anywhere/onboarding_screen.dart';
import 'package:money_anywhere/opportunity_assessment.dart';
import 'package:money_anywhere/opp_screen.dart';
import 'package:money_anywhere/opp_tab.dart' show OppTab;
import 'package:money_anywhere/opportunity_catalog.dart';

const select = 'เชื่อมต่อข้อมูลจำลอง';
const skipAll = 'ข้ามทั้งหมด';
const save = 'บันทึกไว้ในแผนของฉัน';

Map<String, dynamic> listing(String id, String category, {bool mock = false}) =>
    {
      'id': id,
      'title': 'ประกาศ $id',
      'category': category,
      'organization': 'ผู้เผยแพร่ $id',
      'provenance': {
        'dataStatus': mock ? 'mock' : 'live',
        'attribution': 'แหล่ง $id',
      },
      'money': {'basis': 'listing', 'unit': 'บาท/วัน', 'min': 400, 'max': 500},
      'locations': [
        {
          'districtCode': '1047',
          'address': 'บางนา $id',
          'precision': 'exact',
          'lat': 13.66,
          'lng': 100.60,
        },
        {'districtCode': '1033', 'address': 'คลองเตย $id', 'precision': 'city'},
      ],
    };

class FlowApi extends Api {
  FlowApi(Directory directory) : super(storageDirectory: directory);

  final List<String> calls = [];
  final List<Map<String, dynamic>> tasks = [];
  final Map<String, Map<String, dynamic>> entries = {
    'full1': listing('full1', 'job_full'),
    'full2': listing('full2', 'job_full'),
    'free1': listing('free1', 'freelance'),
    'free2': listing('free2', 'freelance'),
    'part1': listing('part1', 'job_part'),
    'sell1': listing('sell1', 'sell'),
  };
  bool user = false,
      configFails = false,
      assessmentFails = false,
      saveFails = false,
      connectFails = false;
  bool? hasMoreMapLocations;
  bool taxPreviewIncomplete = false;
  bool largeText = false;
  final districtCounts = <String, int>{};
  Completer<Map<String, dynamic>>? pendingSave;
  Map<String, dynamic>? previewFacts;
  Map<String, dynamic> profile = {};
  int? profileError;
  Future<Map<String, dynamic>>? pendingProfile, pendingGovLink;
  final pendingSearches = <String, Future<Map<String, dynamic>>>{};

  List<Map<String, String>> get opportunityQueries => calls
      .map(Uri.parse)
      .where((uri) => uri.path == '/v1/opportunities')
      .map((uri) => uri.queryParameters)
      .toList();

  @override
  Future<Map<String, bool>?> currentPurposes() async => {'core': true};

  @override
  Api forDemo(String name) {
    calls.add('demo-device:$name');
    return _OnboardingApi(this);
  }

  @override
  Future<Map<String, dynamic>> get(String path) async {
    calls.add(path);
    final uri = Uri.parse(path);
    switch (uri.path) {
      case '/v1/me/settings':
        return {'largeText': largeText};
      case '/v1/me/profile':
        if (profileError case final status?) {
          throw ApiException(status, 'TEST', 'profile');
        }
        if (pendingProfile case final pending?) return pending;
        return profile;
      case '/v1/me/gov-link':
        if (pendingGovLink case final pending?) return pending;
        return {};
      case '/v1/app-config':
        if (configFails) throw ApiException(503, 'TEST', 'config');
        return {
          'mode': user ? 'user' : 'demo',
          'featureFlags': {'demo': !user},
        };
      case '/v1/demo/personas/gov-prefill':
        if (connectFails) {
          throw ApiException(503, 'TEST', 'โหลดข้อมูลจำลองไม่ได้');
        }
        final ids = uri.queryParameters['sources']?.split(',') ?? [];
        final sources = DemoSource.values.where(
          (source) => ids.contains(source.id),
        );
        Map<String, String> preview(DemoSource source) => switch (source) {
          DemoSource.thaid => {
            'name': 'สมศักดิ์ สมมติ',
            'age': '65 ปี',
            'district': 'ปทุมวัน',
          },
          DemoSource.thangRat => {'card': 'มีบัตรที่ใช้ได้'},
          DemoSource.socialSecurity => {
            'section': 'มาตรา 33',
            'contributions': '8 จาก 15 เดือนก่อนออกงาน',
          },
          DemoSource.dMyTax => {
            'taxYear': '2569',
            if (!taxPreviewIncomplete) 'withholding': '1,250 บาท',
          },
        };
        return {
          'dataStatus': 'mock',
          if (ids.contains('thaid'))
            'identity': {
              'dataStatus': 'mock',
              'derived': {'district': 'ปทุมวัน'},
            },
          'sources': [
            for (final source in sources)
              {
                'field': source.field,
                'label': source.label,
                'value': source.description,
                'preview': preview(source),
              },
          ],
        };
      case '/v1/money':
        if (assessmentFails) throw ApiException(503, 'TEST', 'assessment');
        return {
          'items': [
            {
              'id': 'old_age',
              'title': 'เบี้ยยังชีพผู้สูงอายุ',
              'kind': 'monthly',
              'status': 'need',
            },
          ],
        };
      case '/v1/plans/options':
        return {'items': []};
      case '/v1/tasks':
        return {'items': List.of(tasks)};
      case '/v1/me/memory':
        return {'items': []};
      case '/v1/opportunities':
        final query = uri.queryParameters;
        expectSync(query['area'], 'bangkok');
        final category = query['category'];
        if (query['includeDistrictPins'] == 'true') {
          return {
            'districtPins': [
              if (districtCounts[category] case final count?)
                {
                  'district': 'บางนา',
                  'lat': 13.68,
                  'lng': 100.63,
                  'count': count,
                },
            ],
          };
        }
        final districtCode = query['districtCode'];
        final search = query['q'];
        if (pendingSearches[search] case final pending?) return pending;
        final candidates = entries.values
            .where((item) => category == null || item['category'] == category)
            .where(
              (item) =>
                  districtCode == null ||
                  OpportunityLocation.of(item)
                      .any((location) => location.districtCode == districtCode),
            )
            .where(
              (item) =>
                  search == null || (item['title'] as String).contains(search),
            )
            .toList();
        if (category == null || candidates.length < 2) {
          return {'items': candidates};
        }
        return uri.queryParameters.containsKey('cursor')
            ? {'items': candidates.skip(1).toList()}
            : {
                'items': candidates.take(1).toList(),
                'nextCursor': 'page-two',
                if (hasMoreMapLocations != null)
                  'hasMoreMapLocations': hasMoreMapLocations,
              };
    }
    if (uri.pathSegments.length == 3 &&
        uri.pathSegments[1] == 'opportunities') {
      final item = entries[uri.pathSegments.last];
      if (item == null) throw ApiException(404, 'NOT_FOUND', 'no item');
      return {...item, 'description': 'รายละเอียดล่าสุด ${item['id']}'};
    }
    return {};
  }

  @override
  Future<Map<String, dynamic>> put(String path, Object body) async {
    calls.add('PUT $path');
    expect(path, '/v1/me/profile');
    return profile = Map.of(body as Map<String, dynamic>);
  }

  @override
  Future<Map<String, dynamic>> post(
    String path, [
    Object? body,
    Map<String, String>? headers,
  ]) async {
    calls.add('POST $path');
    if (path == '/v1/money/preview') {
      previewFacts = (body as Map)['facts'] as Map<String, dynamic>;
      return {
        'items': [
          {
            'id': 'old_age',
            'title': 'เบี้ยยังชีพผู้สูงอายุ',
            'kind': 'monthly',
            'status': 'likely',
            'amount': {'value': 600, 'unit': 'บาท/เดือน'},
          },
          {
            'id': 'tax_refund',
            'title': 'เงินคืนภาษี',
            'kind': 'once',
            'status': 'check',
          },
        ],
      };
    }
    if (path == '/v1/tasks') {
      if (saveFails) throw ApiException(503, 'TEST', 'บันทึกไม่สำเร็จ');
      final task = {'id': 't1', ...body as Map<String, dynamic>};
      if (pendingSave case final pending?) await pending.future;
      tasks.add(task);
      return task;
    }
    return {};
  }
}

class _OnboardingApi extends Api {
  _OnboardingApi(this.flow);
  final FlowApi flow;

  @override
  Future<Map<String, dynamic>> get(String path) async => {'items': []};

  @override
  Future<Map<String, dynamic>> post(
    String path, [
    Object? body,
    Map<String, String>? headers,
  ]) async {
    expect(Uri.parse(path).queryParameters.keys, ['sources']);
    flow.calls.add('isolated $path');
    return {
      'dataStatus': 'mock',
      'facts': {'govPension': false},
    };
  }
}

void main() {
  late FlowApi api;

  setUp(() {
    final directory = Directory.systemTemp.createTempSync('thang-rot-test-');
    api = FlowApi(directory);
    addTearDown(() {
      api.close();
      directory.deleteSync(recursive: true);
    });
  });

  Future<void> launch(WidgetTester tester) async {
    await tester.pumpWidget(
      MoneyAnywhereApp(key: UniqueKey(), app: AppState(api), runStartup: true),
    );
    await tester.pumpAndSettle();
  }

  Future<void> choose(WidgetTester tester, String label) async {
    final text = find.text(label);
    if (text.evaluate().isNotEmpty && text.hitTestable().evaluate().isEmpty) {
      await tester.ensureVisible(text.first);
      await tester.pumpAndSettle();
    }
    await tester.tap(text.hitTestable().first);
    await tester.pumpAndSettle();
    if (label == select || label == 'ลองเชื่อมใหม่') {
      await tester.pump(const Duration(milliseconds: 450));
      await tester.pumpAndSettle();
    }
  }

  Future<void> beginAssessment(WidgetTester tester) async {
    expect(find.text('พร้อมเริ่มใช้งาน'), findsOneWidget);
    expect(
      tester
          .widget<FilledButton>(
            find.widgetWithText(FilledButton, 'เริ่มใช้งาน'),
          )
          .onPressed,
      isNull,
    );
    await choose(tester, 'ฉันรับทราบเงื่อนไขการใช้งานและประกาศความเป็นส่วนตัว');
    await choose(tester, 'เริ่มใช้งาน');
  }

  Future<AppState> openJobs(WidgetTester tester) async {
    tester.view.physicalSize = const Size(800, 1080);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final app = AppState(api)..goTab(AppTab.opportunities, group: 'job');
    await tester.pumpWidget(MoneyAnywhereApp(app: app));
    return app;
  }

  bool skillSortSelected(WidgetTester tester) => tester
      .widget<FilterChip>(find.widgetWithText(FilterChip, 'ตรงทักษะของฉัน'))
      .selected;

  const jobCategories = {'job_full', 'job_part', 'freelance'};

  testWidgets(
    'AC-02 connects four bundled sources in order and does not show them again',
    (tester) async {
      await launch(tester);
      for (final source in [
        'ThaID',
        'ทางรัฐ',
        'ประกันสังคม (SSO+)',
        'D-MyTax',
      ]) {
        expect(find.text('เชื่อมต่อ $source'), findsOneWidget);
        expect(
          find.descendant(
            of: find.byType(OnboardingScreen),
            matching: find.byType(Image),
          ),
          findsOneWidget,
        );
        expect(
          find.text('ใช้ข้อมูลจำลองเพื่อประเมินสิทธิ์และรายได้'),
          findsOneWidget,
        );
        await choose(tester, select);
      }
      await beginAssessment(tester);
      expect(api.onboardingChoices, 'yyyy');
      expect(api.calls, contains('demo-device:thang-rot-onboarding'));
      expect(
        api.calls.where((call) => call.startsWith('isolated')).single,
        endsWith('sources=thaid%2CtangRat%2CsocialSecurity%2CdMyTax'),
      );
      expect(api.previewFacts, {'govPension': false});
      expect(find.text('รายเดือน 600 บาท'), findsOneWidget);
      expect(find.text('ครั้งเดียว ยังไม่ทราบยอด'), findsOneWidget);
      await choose(tester, 'ผลประเมินสิทธิ์และสวัสดิการ');
      expect(find.textContaining('ตรวจสอบยอดกับหน่วยงาน'), findsOneWidget);
      await launch(tester);
      expect(find.byType(AlertDialog), findsNothing);
    },
  );

  testWidgets(
    'AC-03 resumes the undecided source and skip remaining keeps selections',
    (tester) async {
      await launch(tester);
      await choose(tester, select);
      await choose(tester, 'ไว้ภายหลัง');
      await launch(tester);
      expect(find.text('เชื่อมต่อ ประกันสังคม (SSO+)'), findsOneWidget);
      await choose(tester, skipAll);
      await beginAssessment(tester);
      expect(api.onboardingChoices, 'ynnn');
      expect(
        api.calls.where((call) => call.startsWith('isolated')).single,
        endsWith('sources=thaid'),
      );
    },
  );

  testWidgets('AC-03 skipping everything loads only the primary assessment', (
    tester,
  ) async {
    await launch(tester);
    await choose(tester, skipAll);
    await beginAssessment(tester);
    expect(api.onboardingChoices, 'nnnn');
    expect(api.calls.where((call) => call.startsWith('isolated')), isEmpty);
    expect(find.text('ข้อมูลยังไม่พอประเมิน'), findsOneWidget);
  });

  testWidgets('connection error can be retried, and back preserves choices', (
    tester,
  ) async {
    await launch(tester);
    api.connectFails = true;
    await choose(tester, select);
    expect(find.text('โหลดข้อมูลจำลองไม่ได้'), findsOneWidget);
    expect(api.onboardingChoices, isEmpty);
    api.connectFails = false;
    await choose(tester, 'ลองเชื่อมใหม่');
    expect(find.text('เชื่อมต่อ ทางรัฐ'), findsOneWidget);
    await tester.tap(find.byTooltip('ย้อนกลับ'));
    await tester.pumpAndSettle();
    expect(find.text('เชื่อมต่อ ThaID'), findsOneWidget);
    await choose(tester, 'ไว้ภายหลัง');
    await choose(tester, skipAll);
    await beginAssessment(tester);
    expect(api.onboardingChoices, 'nnnn');
  });

  testWidgets(
    'four synthetic previews render before connecting on a small screen',
    (tester) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      api.largeText = true;
      await tester.pumpWidget(
        MoneyAnywhereApp(
          app: AppState(api)..largeText.value = true,
          runStartup: true,
        ),
      );
      await tester.pumpAndSettle();
      expect(
        MediaQuery.textScalerOf(tester.element(find.byType(OnboardingScreen)))
            .scale(10),
        greaterThan(10),
      );
      for (final values in [
        ['สมศักดิ์ สมมติ', '65 ปี', 'ปทุมวัน'],
        ['มีบัตรที่ใช้ได้'],
        ['มาตรา 33', '8 จาก 15 เดือนก่อนออกงาน'],
        ['2569', '1,250 บาท'],
      ]) {
        for (final value in values) {
          await tester.ensureVisible(find.text(value));
          expect(find.text(value).hitTestable(), findsOneWidget);
        }
        expect(find.text('DEMO / MOCK'), findsOneWidget);
        expect(api.onboardingChoices.contains('y'), isFalse);
        await choose(tester, 'ไว้ภายหลัง');
        expect(tester.takeException(), isNull);
      }
      expect(api.onboardingChoices, 'nnnn');
      expect(api.calls.where((call) => call.startsWith('isolated')), isEmpty);
    },
  );

  testWidgets(
    'unavailable preview can be retried without filling a missing value',
    (tester) async {
      api.saveOnboardingChoices('nnn');
      api.connectFails = true;
      api.taxPreviewIncomplete = true;
      await launch(tester);
      expect(find.text('ยังไม่มีข้อมูล'), findsNWidgets(2));
      api.connectFails = false;
      await choose(tester, 'ลองโหลดค่าตัวอย่างอีกครั้ง');
      expect(find.text('2569'), findsOneWidget);
      expect(find.text('ยังไม่มีข้อมูล'), findsOneWidget);
      expect(find.text('1,250 บาท'), findsNothing);
      expect(api.onboardingChoices, 'nnn');
    },
  );

  testWidgets(
    'AC-04 unavailable config leaves onboarding pending and user mode can retry assessment',
    (tester) async {
      api.configFails = true;
      api.user = true;
      await launch(tester);
      expect(find.text('ตรวจโหมดแอปไม่ได้'), findsOneWidget);
      api.configFails = false;
      api.assessmentFails = true;
      await choose(tester, 'ลองใหม่');
      expect(find.text('ยังประเมินไม่สำเร็จ'), findsOneWidget);
      api.assessmentFails = false;
      await choose(tester, 'ลองใหม่');
      expect(find.text('ผลประเมินสิทธิ์และสวัสดิการ'), findsOneWidget);
      expect(api.onboardingChoices, isEmpty);
      expect(find.byType(AlertDialog), findsNothing);
    },
  );

  testWidgets('AC-06 unions category pages and retains filters after detail', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 980);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final app = AppState(api)..goTab(AppTab.opportunities, group: 'job');
    await tester.pumpWidget(MoneyAnywhereApp(app: app));
    await tester.pumpAndSettle();
    await choose(tester, 'ประเภทงาน');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(app.tab.value, AppTab.opportunities);
    expect(find.byType(CheckboxMenuButton), findsNothing);
    await choose(tester, 'ประเภทงาน');
    await choose(tester, 'งานประจำ');
    await choose(tester, 'ฟรีแลนซ์');
    await tester.sendKeyEvent(LogicalKeyboardKey.escape);
    await tester.pumpAndSettle();
    expect(find.text('ประเภทงาน (2)'), findsOneWidget);
    expect(find.text('ประกาศ part1'), findsNothing);
    if (find.text('โหลดเพิ่ม').hitTestable().evaluate().isEmpty) {
      await tester.scrollUntilVisible(
        find.text('โหลดเพิ่ม'),
        180,
        scrollable: find
            .descendant(
              of: find.byType(CustomScrollView),
              matching: find.byType(Scrollable),
            )
            .first,
      );
    }
    await choose(tester, 'โหลดเพิ่ม');
    expect(
      api.calls.where(
        (call) =>
            call.contains('cursor=page-two') && call.contains('category='),
      ),
      hasLength(2),
    );
    await tester.ensureVisible(find.text('ประกาศ free2'));
    await choose(tester, 'ประกาศ free2');
    expect(find.text('รายละเอียดล่าสุด free2'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.text('ประเภทงาน (2)'), findsOneWidget);
    expect(find.text('ประกาศ part1'), findsNothing);
    await choose(tester, 'ดูแผนที่');
    expect(find.text('ยังไม่มีพิกัดสำหรับตัวกรองนี้'), findsOneWidget);
    const lanes = {
      'สิทธิ์และสวัสดิการ': {'welfare', 'refund', 'owed'},
      'ขายสินค้า': {'sell'},
      'อื่น ๆ': {'assets', 'grant', 'skill'},
      'ทั้งหมด': {null},
    };
    for (final lane in lanes.entries) {
      final before = api.calls.length;
      await choose(tester, lane.key);
      final categories = api.calls
          .skip(before)
          .where((call) => call.startsWith('/v1/opportunities?'))
          .map((call) => Uri.parse(call).queryParameters['category'])
          .toSet();
      expect(categories, lane.value);
    }
  });

  testWidgets(
    'profile district and skills are applied to the initial jobs view',
    (tester) async {
      api.profile = {
        'district': ' เขต บางนา ',
        'skills': ['ทำอาหาร'],
        'hoursPerWeek': 'เต็มเวลา',
      };
      api.entries['part1']!['skills'] = ['ทำอาหาร'];
      api.entries['free1']!['title'] = 'รับคนทำอาหาร';
      await openJobs(tester);
      await tester.pumpAndSettle();

      expect(
        api.opportunityQueries.map((query) => query['category']).toSet(),
        jobCategories,
      );
      for (final query in api.opportunityQueries) {
        expect(query['districtCode'], '1047');
        expect(query['district'], 'บางนา');
        expect(query, isNot(contains('q')));
      }
      expect(find.widgetWithText(TextButton, 'เขตบางนา'), findsOneWidget);
      expect(find.text('ประเภทงาน'), findsOneWidget);
      expect(skillSortSelected(tester), isTrue);
      final unmatched = find.text('ประกาศ full1');
      expect(unmatched, findsOneWidget);
      for (final match in ['ประกาศ part1', 'รับคนทำอาหาร']) {
        expect(
          tester.getTopLeft(find.text(match)).dy,
          lessThan(tester.getTopLeft(unmatched).dy),
        );
      }
      expect(find.text('ตรงกับทักษะของคุณ'), findsNWidgets(2));

      await choose(tester, 'เขตบางนา');
      await choose(tester, 'เขตคลองเตย');
      expect(api.opportunityQueries.last['districtCode'], '1033');
      expect(skillSortSelected(tester), isTrue);

      await choose(tester, 'ประเภทงาน');
      await choose(tester, 'พาร์ตไทม์');
      await choose(tester, 'ฟรีแลนซ์');
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      final search = find.byType(TextField);
      final beforeSearch = api.opportunityQueries.length;
      await tester.enterText(search, 'ทำอาหาร');
      await tester.pumpAndSettle();
      final queries = api.opportunityQueries.skip(beforeSearch);
      expect(queries.map((query) => query['category']).toSet(), {
        'job_part',
        'freelance',
      });
      expect(queries.every((query) => query['q'] == 'ทำอาหาร'), isTrue);
      expect(skillSortSelected(tester), isTrue);
      expect(find.text('รับคนทำอาหาร'), findsOneWidget);

      await choose(tester, 'ตรงทักษะของฉัน');
      expect(skillSortSelected(tester), isFalse);
      await choose(tester, 'เขตคลองเตย');
      await choose(tester, 'ทุกเขตในกรุงเทพฯ');
      expect(api.opportunityQueries.last, isNot(contains('districtCode')));
      await choose(tester, 'ขายสินค้า');
      await choose(tester, 'หางาน');
      await choose(tester, 'แผนของฉัน');
      await choose(tester, 'โอกาส');
      expect(
        find.widgetWithText(TextButton, 'ทุกเขตในกรุงเทพฯ'),
        findsOneWidget,
      );
      expect(find.text('ประเภทงาน (2)'), findsOneWidget);
      expect(tester.widget<TextField>(search).controller?.text, 'ทำอาหาร');
      expect(skillSortSelected(tester), isFalse);

      await tester.tap(find.byTooltip('ล้างคำค้น'));
      await tester.pumpAndSettle();
      expect(api.opportunityQueries.last, isNot(contains('q')));
      await choose(tester, 'ตรงทักษะของฉัน');
      expect(skillSortSelected(tester), isTrue);
      expect(
        api.calls.where((call) => call.startsWith('POST /v1/ai/')),
        isEmpty,
      );
      expect(
        api.calls.where((call) => call.startsWith('PUT /v1/me/')),
        isEmpty,
      );
    },
  );

  for (final (label, district, error) in [
    ('empty', null, null),
    ('unknown district', 'เมืองนนทบุรี', null),
    ('missing', null, 404),
    ('unavailable', null, 503),
  ]) {
    testWidgets('$label profile starts with all districts and skill sort off', (
      tester,
    ) async {
      api.profile = {'district': ?district};
      api.profileError = error;
      await openJobs(tester);
      await tester.pumpAndSettle();

      expect(
        find.widgetWithText(TextButton, 'ทุกเขตในกรุงเทพฯ'),
        findsOneWidget,
      );
      expect(skillSortSelected(tester), isFalse);
      expect(find.text('ประกาศ full1'), findsOneWidget);
      expect(api.opportunityQueries, hasLength(jobCategories.length));
      for (final query in api.opportunityQueries) {
        expect(query, isNot(contains('districtCode')));
        expect(query, isNot(contains('district')));
      }
    });
  }

  testWidgets(
    'jobs use the manual district while profile overview keeps the ThaID district',
    (tester) async {
      api.user = true;
      api.profile = {
        'district': 'บางนา',
        'skills': ['ทำอาหาร'],
      };
      final link = Completer<Map<String, dynamic>>();
      api.pendingGovLink = link.future;
      await openJobs(tester);
      await tester.pump();
      expect(api.calls, contains('/v1/me/gov-link'));
      expect(api.opportunityQueries, hasLength(jobCategories.length));
      expect(
        api.opportunityQueries.map((query) => query['districtCode']).toSet(),
        {'1047'},
      );
      link.complete({
        'status': 'connected',
        'identity': {
          'dataStatus': 'live',
          'claimsVerified': true,
          'derived': {'district': 'เขตคลองเตย'},
        },
      });
      await tester.pumpAndSettle();
      expect(find.widgetWithText(TextButton, 'เขตบางนา'), findsOneWidget);
      expect(api.opportunityQueries.last['districtCode'], '1047');
      await choose(tester, 'สิทธิ์และสวัสดิการ');
      expect(api.opportunityQueries.last['districtCode'], '1033');
      await choose(tester, 'หางาน');
      expect(api.opportunityQueries.last['districtCode'], '1047');
      await choose(tester, 'เขตบางนา');
      await choose(tester, 'ทุกเขตในกรุงเทพฯ');
      expect(
        find.widgetWithText(TextButton, 'ทุกเขตในกรุงเทพฯ'),
        findsOneWidget,
      );
      expect(api.opportunityQueries.last, isNot(contains('districtCode')));
      await choose(tester, 'บัญชี');
      await choose(tester, 'โปรไฟล์');
      expect(find.text('เขตคลองเตย'), findsWidgets);
    },
  );

  testWidgets('jobs fall back to ThaID for an unsupported manual district', (
    tester,
  ) async {
    api.user = true;
    api.profile = {'district': 'เมืองนนทบุรี'};
    final link = Completer<Map<String, dynamic>>();
    api.pendingGovLink = link.future;
    await openJobs(tester);
    await tester.pump();
    expect(api.opportunityQueries, isEmpty);
    link.complete({
      'status': 'connected',
      'identity': {
        'dataStatus': 'live',
        'claimsVerified': true,
        'derived': {'district': 'เขตคลองเตย'},
      },
    });
    await tester.pumpAndSettle();
    expect(find.widgetWithText(TextButton, 'เขตคลองเตย'), findsOneWidget);
    expect(
      api.opportunityQueries.map((query) => query['districtCode']).toSet(),
      {'1033'},
    );
  });

  testWidgets(
    'a delayed profile respects explicit all districts and skill sort off',
    (tester) async {
      final profile = Completer<Map<String, dynamic>>();
      api.pendingProfile = profile.future;
      final app = await openJobs(tester);
      await tester.pump();
      expect(api.opportunityQueries, isEmpty);

      await tester.tap(find.text('ตรงทักษะของฉัน'));
      await tester.pump();
      expect(skillSortSelected(tester), isTrue);
      await tester.tap(find.text('ตรงทักษะของฉัน'));
      await tester.tap(find.widgetWithText(TextButton, 'ทุกเขตในกรุงเทพฯ'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      await tester.tap(find.widgetWithText(ListTile, 'ทุกเขตในกรุงเทพฯ'));
      await tester.pumpAndSettle();
      expect(find.text('ประกาศ full1'), findsOneWidget);

      app.goTab(AppTab.plans);
      await tester.pumpAndSettle();
      profile.complete({
        'district': 'พระโขนง',
        'skills': ['ทำอาหาร'],
      });
      await tester.pumpAndSettle();
      app.goTab(AppTab.opportunities);
      await tester.pumpAndSettle();
      expect(
        find.widgetWithText(TextButton, 'ทุกเขตในกรุงเทพฯ'),
        findsOneWidget,
      );
      expect(skillSortSelected(tester), isFalse);
      expect(api.opportunityQueries, hasLength(jobCategories.length));
      expect(
        api.opportunityQueries.every((q) => !q.containsKey('districtCode')),
        isTrue,
      );
    },
  );

  testWidgets(
    'the newest profile and search win when earlier responses finish last',
    (tester) async {
      final olderProfile = Completer<Map<String, dynamic>>();
      api.pendingProfile = olderProfile.future;
      final app = await openJobs(tester);
      await tester.pump();
      expect(api.calls, contains('/v1/me/profile'));

      api.pendingProfile = null;
      api.profile = {
        'district': 'บางนา',
        'skills': ['ทำอาหาร'],
      };
      app.bump();
      await tester.pumpAndSettle();
      expect(find.widgetWithText(TextButton, 'เขตบางนา'), findsOneWidget);
      expect(skillSortSelected(tester), isTrue);

      final olderSearch = Completer<Map<String, dynamic>>();
      api.pendingSearches['เก่า'] = olderSearch.future;
      api.entries['part1']!['title'] = 'ประกาศล่าสุด ทำอาหาร';
      await tester.enterText(find.byType(TextField), 'เก่า');
      await tester.pump(const Duration(milliseconds: 350));
      expect(api.opportunityQueries.last['q'], 'เก่า');
      await tester.enterText(find.byType(TextField), 'ล่าสุด');
      await tester.pumpAndSettle();

      olderProfile.complete({'district': 'พระโขนง'});
      olderSearch.complete({
        'items': [listing('old', 'job_part')],
      });
      await tester.pumpAndSettle();
      expect(find.widgetWithText(TextButton, 'เขตบางนา'), findsOneWidget);
      expect(find.text('ประกาศล่าสุด ทำอาหาร'), findsOneWidget);
      expect(find.text('ประกาศ old'), findsNothing);
      expect(find.text('ตรงกับทักษะของคุณ'), findsOneWidget);
      expect(skillSortSelected(tester), isTrue);
    },
  );

  testWidgets(
    'saving a profile updates only filters still following the profile',
    (tester) async {
      api.profile = {
        'district': 'บางนา',
        'skills': ['ทำอาหาร'],
      };
      await openJobs(tester);
      await tester.pumpAndSettle();
      await choose(tester, 'ตรงทักษะของฉัน');

      Future<void> saveProfileDistrict(String district) async {
        await choose(tester, 'บัญชี');
        await choose(tester, 'โปรไฟล์');
        await choose(tester, 'แก้ไขโปรไฟล์');
        await tester.tap(
          find.descendant(
            of: find.byKey(const ValueKey('เขตที่อาศัย')),
            matching: find.byType(DropdownButton<String>),
          ),
        );
        await tester.pumpAndSettle();
        await choose(tester, district);
        await choose(tester, 'บันทึกโปรไฟล์');
        await tester.pageBack();
        await tester.pumpAndSettle();
        await choose(tester, 'โอกาส');
      }

      expect(api.opportunityQueries.last['districtCode'], '1047');
      await saveProfileDistrict('คลองสาน');
      expect(api.opportunityQueries.last['districtCode'], '1018');
      expect(find.widgetWithText(TextButton, 'เขตคลองสาน'), findsOneWidget);
      expect(skillSortSelected(tester), isFalse);

      await choose(tester, 'เขตคลองสาน');
      await choose(tester, 'เขตคลองเตย');
      final lastChoice = api.opportunityQueries.length;
      await saveProfileDistrict('คลองสามวา');
      expect(api.profile['district'], 'คลองสามวา');
      expect(api.opportunityQueries, hasLength(lastChoice));
      expect(api.opportunityQueries.last['districtCode'], '1033');
      expect(find.widgetWithText(TextButton, 'เขตคลองเตย'), findsOneWidget);
      expect(skillSortSelected(tester), isFalse);
      expect(
        api.calls.where((call) => call == 'PUT /v1/me/profile'),
        hasLength(2),
      );
    },
  );

  test('AC-07 only in-range exact database coordinates qualify and legacy district names resolve', () {
    const known = {
      'district': 'เขตบางนา',
      'precision': 'exact',
      'lat': 13.66,
      'lng': 100.60,
    };
    expect(OpportunityLocation(known).districtCode, '1047');
    expect(OpportunityLocation(known).point, isNull);
    const db = {...known, 'coordinateSource': 'database'};
    expect(OpportunityLocation(db).point, isNotNull);
    expect(OpportunityLocation({...db, 'lat': 91}).point, isNull);
    expect(OpportunityLocation({...db, 'workMode': 'remote'}).point, isNull);
    expect(
      OpportunityLocation({...db, 'areaType': 'service_area'}).point,
      isNull,
    );
  });

  testWidgets(
    'AC-07 the list and a database pin open the same opportunity ID',
    (tester) async {
      tester.view.physicalSize = const Size(720, 1080);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final entry = api.entries['full1']!;
      final locations = entry['locations'] as List;
      (locations.first as Map)['coordinateSource'] = 'database';
      api.profile = {'district': 'บางนา'};
      final app = AppState(api)..oppGroup.value = 'job';
      await tester.pumpWidget(MaterialApp(home: OppTab(app: app)));
      await tester.pumpAndSettle();
      await choose(tester, 'ประกาศ full1');
      expect(find.text('รายละเอียดล่าสุด full1'), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
      await choose(tester, 'ดูแผนที่');
      expect(
        api.opportunityQueries.map((query) => query['districtCode']).toSet(),
        {'1047'},
      );
      expect(
        api.opportunityQueries.any((q) => q['includeDistrictPins'] == 'true'),
        isTrue,
      );
      final pin = find.byTooltip('ประกาศ full1');
      expect(pin, findsOneWidget);
      expect(find.byTooltip('ประกาศ free1'), findsNothing);
      await tester.tap(pin);
      await tester.pumpAndSettle();
      expect(find.text('รายละเอียดล่าสุด full1'), findsOneWidget);
      expect(find.text('บางนา full1'), findsOneWidget);
      expect(find.text('คลองเตย full1'), findsNothing);
    },
  );

  testWidgets(
    'map skips later pages without pins and list can still load them',
    (tester) async {
      tester.view.physicalSize = const Size(720, 1080);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      api.hasMoreMapLocations = false;
      final app = AppState(api)..oppGroup.value = 'job';
      await tester.pumpWidget(MaterialApp(home: OppTab(app: app)));
      await tester.pumpAndSettle();

      await choose(tester, 'ดูแผนที่');
      expect(find.text('ยังไม่มีพิกัดสำหรับตัวกรองนี้'), findsOneWidget);
      expect(
        api.calls.any((call) => call.contains('cursor=page-two')),
        isFalse,
      );

      await choose(tester, 'โหลดเพิ่ม');
      expect(api.calls.any((call) => call.contains('cursor=page-two')), isTrue);
      expect(find.text('ประกาศ full2'), findsOneWidget);
    },
  );

  testWidgets('map combines demo district counts and opens the scoped list', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(720, 1080);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    api.hasMoreMapLocations = false;
    api.districtCounts.addAll({'job_full': 20, 'job_part': 20});
    final locations = api.entries['full1']!['locations'] as List;
    (locations.first as Map)['coordinateSource'] = 'database';
    final app = AppState(api)..oppGroup.value = 'job';
    await tester.pumpWidget(MaterialApp(home: OppTab(app: app)));
    await tester.pumpAndSettle();

    await choose(tester, 'ดูแผนที่');
    expect(find.byTooltip('ประกาศ full1'), findsOneWidget);
    expect(find.textContaining('DEMO · 1 เขต'), findsOneWidget);
    final districtPin = find.byTooltip('เขตบางนา 40 รายการจำลอง');
    expect(districtPin, findsOneWidget);
    await tester.tap(districtPin);
    await tester.pumpAndSettle();

    expect(find.widgetWithText(TextButton, 'เขตบางนา'), findsOneWidget);
    expect(find.text('ดูแผนที่'), findsOneWidget);
    expect(
      api.calls.map(Uri.parse).any((uri) {
        final query = uri.queryParameters;
        return query['districtCode'] == '1047' && query['district'] == 'บางนา';
      }),
      isTrue,
    );
  });

  testWidgets(
    'AC-08 opens an ID with district context and handles missing IDs',
    (tester) async {
      final app = AppState(api);
      await tester.pumpWidget(MoneyAnywhereApp(app: app));
      await tester.pumpAndSettle();
      final nav = tester.state<NavigatorState>(find.byType(Navigator).first);
      void open(String id, String? district) => nav.pushNamed<void>(
        '/opportunities/$id${district == null ? '' : '?districtCode=$district'}',
      );
      Color? chipColor(String label) =>
          tester.widget<Chip>(find.widgetWithText(Chip, label)).backgroundColor;
      open('full1', '1047');
      await tester.pumpAndSettle();
      expect(find.text('บางนา full1'), findsOneWidget);
      expect(find.text('คลองเตย full1'), findsNothing);
      final jobColor = chipColor('งานประจำ');
      await tester.pageBack();
      await tester.pumpAndSettle();
      open('full2', '1033');
      await tester.pumpAndSettle();
      expect(find.text('คลองเตย full2'), findsOneWidget);
      expect(chipColor('งานประจำ'), jobColor);
      await tester.pageBack();
      await tester.pumpAndSettle();
      open('sell1', null);
      await tester.pumpAndSettle();
      expect(chipColor('ขายสินค้า'), isNot(jobColor));
      await tester.pageBack();
      await tester.pumpAndSettle();
      open('unknown', null);
      await tester.pumpAndSettle();
      expect(find.text('ไม่พบรายการนี้หรือรายการหมดอายุแล้ว'), findsOneWidget);
      await choose(tester, 'กลับไปโอกาส');
      expect(find.text('โอกาส'), findsWidgets);
    },
  );

  testWidgets(
    'AC-09 saves once, reflects backend on reopen and permits retry after failure',
    (tester) async {
      final app = AppState(api);
      Future<void> open() async {
        await tester.pumpWidget(
          MaterialApp(
            key: UniqueKey(),
            home: OppScreen(app: app, opportunityId: 'full1'),
          ),
        );
        await tester.pumpAndSettle();
      }

      await open();
      expect(find.text('ลิงก์ประกาศต้นทางยังไม่พร้อมใช้งาน'), findsOneWidget);
      api.saveFails = true;
      await choose(tester, save);
      expect(find.text('บันทึกแล้ว'), findsNothing);
      api.saveFails = false;
      api.pendingSave = Completer();
      await tester.ensureVisible(find.text(save));
      await tester.tap(find.text(save));
      await tester.pump();
      final saving = find.widgetWithText(FilledButton, 'กำลังบันทึก');
      expect(tester.widget<FilledButton>(saving).onPressed, isNull);
      api.pendingSave!.complete({});
      await tester.pumpAndSettle();
      expect(api.tasks, hasLength(1));
      expect(find.text('บันทึกแล้ว'), findsOneWidget);
      await open();
      expect(find.text('บันทึกแล้ว'), findsOneWidget);
      api.tasks.clear();
      await open();
      expect(find.text(save), findsOneWidget);
    },
  );
}
