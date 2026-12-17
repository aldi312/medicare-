import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/data/services/admin_csv_exporter.dart';
import 'package:mobile/data/services/consultation_attachment_picker.dart';
import 'package:mobile/data/services/profile_image_picker.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const profileChannel = MethodChannel('com.medicare.mobile/profile_image');
  const attachmentChannel = MethodChannel('com.medicare.mobile/attachments');
  const csvChannel = MethodChannel('com.medicare.mobile/admin_csv');
  final messenger =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;

  tearDown(() {
    messenger.setMockMethodCallHandler(profileChannel, null);
    messenger.setMockMethodCallHandler(attachmentChannel, null);
    messenger.setMockMethodCallHandler(csvChannel, null);
  });

  group('Android picker bridges', () {
    test('profile image returns bytes and cancellation returns null', () async {
      final picker = AndroidProfileImagePicker();
      messenger.setMockMethodCallHandler(
        profileChannel,
        (call) async => {
          'mimeType': 'image/jpeg',
          'bytes': Uint8List.fromList([1, 2, 3]),
        },
      );
      final image = await picker.pickImage();
      expect(image?.mimeType, 'image/jpeg');
      expect(image?.bytes, [1, 2, 3]);
      expect(image?.dataUrl, 'data:image/jpeg;base64,AQID');

      messenger.setMockMethodCallHandler(profileChannel, (call) async => null);
      expect(await picker.pickImage(), isNull);
    });

    test(
      'profile image reports oversized and malformed picker results',
      () async {
        final picker = AndroidProfileImagePicker();
        messenger.setMockMethodCallHandler(
          profileChannel,
          (call) async => {'mimeType': 'image/png', 'isTooLarge': true},
        );
        expect((await picker.pickImage())?.isTooLarge, isTrue);

        messenger.setMockMethodCallHandler(
          profileChannel,
          (call) async => {'mimeType': 'image/png', 'bytes': 'not bytes'},
        );
        await expectLater(picker.pickImage(), throwsA(isA<FormatException>()));
      },
    );

    test(
      'consultation attachment preserves content and handles cancel',
      () async {
        final picker = AndroidConsultationAttachmentPicker();
        messenger.setMockMethodCallHandler(attachmentChannel, (call) async {
          expect(call.method, 'pickConsultationAttachment');
          expect(call.arguments, {'maxBytes': 3500000});
          return {
            'name': 'hasil.pdf',
            'mimeType': 'application/pdf',
            'bytes': Uint8List.fromList([4, 5]),
          };
        });
        final attachment = await picker.pick(maxBytes: 3500000);
        expect(attachment?.name, 'hasil.pdf');
        expect(attachment?.dataUrl, 'data:application/pdf;base64,BAU=');

        messenger.setMockMethodCallHandler(
          attachmentChannel,
          (call) async => null,
        );
        expect(await picker.pick(maxBytes: 3500000), isNull);
      },
    );

    test(
      'consultation attachment rejects size and malformed results',
      () async {
        final picker = AndroidConsultationAttachmentPicker();
        messenger.setMockMethodCallHandler(
          attachmentChannel,
          (call) async => {'isTooLarge': true},
        );
        await expectLater(
          picker.pick(maxBytes: 450000),
          throwsA(isA<FormatException>()),
        );

        messenger.setMockMethodCallHandler(
          attachmentChannel,
          (call) async => {
            'name': 'unknown.bin',
            'mimeType': 'application/octet-stream',
            'bytes': Uint8List.fromList([9]),
          },
        );
        await expectLater(
          picker.pick(maxBytes: 450000),
          throwsA(isA<FormatException>()),
        );
      },
    );

    test('CSV export sends UTF-8 content to the Android save dialog', () async {
      const exporter = AndroidAdminCsvExporter();
      messenger.setMockMethodCallHandler(csvChannel, (call) async {
        expect(call.method, 'saveCsv');
        expect(call.arguments, {
          'filename': 'medicare-analytics-2026-03-16.csv',
          'contents': 'header,value\r\nrow,1',
        });
        return 'content://downloads/document/1';
      });

      expect(
        await exporter.saveCsv(
          filename: 'medicare-analytics-2026-03-16.csv',
          contents: 'header,value\r\nrow,1',
        ),
        'content://downloads/document/1',
      );

      messenger.setMockMethodCallHandler(csvChannel, (call) async => null);
      expect(
        await exporter.saveCsv(filename: 'report.csv', contents: 'data'),
        isNull,
      );
    });
  });
}
