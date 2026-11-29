import 'plan_info.dart';

const _demoFormPath = '/docs/mockups/job-application.html';

bool isJobApplicationDemoUri(Uri uri) => uri.path.endsWith(_demoFormPath);

Uri? jobApplicationSourceUri(Object? value) {
  final uri = planWebUri(value);
  if (uri == null ||
      isJobApplicationDemoUri(uri) ||
      uri.path.endsWith('/docs/mockups/opportunity-info.html') ||
      uri.host.endsWith('.invalid') ||
      uri.host.endsWith('.test')) {
    return null;
  }
  return uri;
}

String jobApplicationDemoUrl(String baseUrl, String title) =>
    '$baseUrl$_demoFormPath#title=${Uri.encodeComponent(title)}';
