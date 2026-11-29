import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'common.dart';
import 'money.dart';
import 'opportunity_assessment.dart';
import 'plan_info.dart';
import 'task_screen.dart';

class IncomeIdeaScreen extends StatefulWidget {
  const IncomeIdeaScreen({super.key, required this.app, required this.ideaId});

  final AppState app;
  final String ideaId;

  @override
  State<IncomeIdeaScreen> createState() => _IncomeIdeaScreenState();
}

class _IncomeIdeaScreenState extends State<IncomeIdeaScreen> {
  late Future<Map<String, dynamic>> idea;
  String? taskId;
  bool saving = false;

  @override
  void initState() {
    super.initState();
    idea = _load();
  }

  Future<Map<String, dynamic>> _load() async {
    final result = await widget.app.api.get(
      '/v1/plans/ideas/${Uri.encodeComponent(widget.ideaId)}',
    );
    await _findSavedTask();
    return result;
  }

  Future<void> _findSavedTask() async {
    try {
      final tasks = itemsOf(await widget.app.api.get('/v1/tasks'));
      if (!mounted) return;
      final saved = tasks.where((task) => task['ideaId'] == widget.ideaId);
      setState(() => taskId = saved.firstOrNull?['id'] as String?);
    } on ApiException {
      // The create endpoint also returns the existing plan for this idea.
    }
  }

  Future<void> _save(String title) async {
    setState(() => saving = true);
    try {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('บันทึกเข้าแผนของฉัน?'),
          content: Text(title),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('ยกเลิก'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('ยืนยันบันทึก'),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
      if (await saveToPlan(context, widget.app, ideaId: widget.ideaId)) {
        if (mounted) await _findSavedTask();
      }
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  Future<void> _openTask(String id) async {
    await Navigator.push<void>(
      context,
      MaterialPageRoute(
        builder: (_) => TaskScreen(app: widget.app, taskId: id),
      ),
    );
    if (mounted) await _findSavedTask();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('ไอเดียรายได้จากทักษะ')),
    body: FutureBuilder<Map<String, dynamic>>(
      future: idea,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          final error = snapshot.error;
          return Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  error is ApiException ? error.message : 'เปิดไอเดียไม่ได้',
                ),
                TextButton(
                  onPressed: () => setState(() => idea = _load()),
                  child: const Text('ลองใหม่'),
                ),
              ],
            ),
          );
        }
        final detail = snapshot.data;
        if (detail == null) {
          return const Center(child: CircularProgressIndicator());
        }
        final title = '${detail['title']}';
        final net = detail['netPerMonth'] as List;
        final id = taskId;
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            PlanHeading(
              info: PlanInfo(const {}, detail, PlanSourceState.available),
            ),
            PlanSection('ประมาณการรายได้', [
              Text(
                'สุทธิ ${baht(net.first as num)}–${baht(net.last as num)} ต่อเดือน',
              ),
              for (final assumption
                  in detail['assumptions'] as List? ?? const [])
                Text('• $assumption'),
              Text('${detail['risk']}'),
              const Text('รายได้จริงขึ้นกับยอดขายหรือจำนวนงานที่ได้รับ'),
            ]),
            PlanSection('ขั้นตอนลงมือทำ', [
              for (final (index, step) in (detail['steps'] as List).indexed)
                Text('${index + 1}. $step'),
            ]),
            FilledButton(
              onPressed: saving
                  ? null
                  : id == null
                  ? () => _save(title)
                  : () => _openTask(id),
              child: Text(id == null ? 'บันทึกเข้าแผนของฉัน' : 'เปิดแผนของฉัน'),
            ),
          ],
        );
      },
    ),
  );
}
