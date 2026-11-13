"""Pruebas sin red del motor de descarga y de la API local."""

import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

import yt_dlp

import app as backend
import downloader


def job_in(folder, filename='clip', is_audio=False):
    return downloader.DownloadJob('https://youtu.be/x', filename, is_audio, 'Mejor', Path(folder))


class SanitizeFilename(unittest.TestCase):
    def test_removes_characters_invalid_on_windows(self):
        self.assertEqual(downloader.sanitize_filename('a<b>:c"/d|e?*f'), 'abcdef')

    def test_reserved_windows_names_are_prefixed(self):
        for name in ('CON', 'nul', 'COM1', 'LPT9.txt'):
            self.assertTrue(downloader.sanitize_filename(name).startswith('_'), name)

    def test_truncation_never_leaves_a_trailing_dot_or_space(self):
        name = 'a' * 148 + '. b'
        self.assertEqual(downloader.sanitize_filename(name), 'a' * 148)

    def test_empty_name_falls_back(self):
        self.assertEqual(downloader.sanitize_filename(' ... '), 'video')


class OutputTemplate(unittest.TestCase):
    def test_title_field_is_not_expanded_by_yt_dlp(self):
        options = {'quiet': True, 'paths': {'home': 'C:/x'}, 'outtmpl': '%(title)s.%(ext)s'}
        for title in ('%USERPROFILE%', '%(id)s', '$USERNAME', '100% real'):
            path = yt_dlp.YoutubeDL(options).prepare_filename({'id': 'VID', 'ext': 'mp4', 'title': title})
            self.assertEqual(Path(path).name, f'{title}.mp4')
            self.assertEqual(Path(path).parent, Path('C:/x'))

    def test_literal_path_survives_expansion(self):
        options = {'quiet': True, 'paths': {'home': downloader._literal_path(Path('C:/100%/%TEMP%/$USERNAME'))},
                   'outtmpl': 'a.%(ext)s'}
        path = yt_dlp.YoutubeDL(options).prepare_filename({'id': 'VID', 'ext': 'mp4'})
        self.assertEqual(Path(path), Path('C:/100%/%TEMP%/$USERNAME/a.mp4'))


class VideoSource(unittest.TestCase):
    def test_accepts_supported_hosts(self):
        for url, platform in (('https://m.youtube.com/watch?v=a', 'YouTube'), ('https://youtu.be/a', 'YouTube'),
                              ('https://vm.tiktok.com/a', 'TikTok'), ('https://www.instagram.com/reel/a', 'Instagram')):
            self.assertEqual(downloader.video_source(url)[1], platform)

    def test_rejects_lookalike_and_malformed_urls(self):
        for url in ('https://youtube.com.evil.com/a', 'https://evilyoutube.com/a', 'ftp://youtube.com/a',
                    'https://user@youtube.com/a', 'https://you\ttube.com/a', 'https://evil.com\n.youtube.com/',
                    '', None, 123):
            with self.assertRaises(ValueError, msg=repr(url)):
                downloader.video_source(url)


class AllowedExtractors(unittest.TestCase):
    def test_generic_extractor_is_excluded_and_platforms_kept(self):
        ydl = yt_dlp.YoutubeDL(dict(downloader._BASE_OPTIONS))
        loaded = {extractor.IE_NAME for extractor in ydl._ies.values()}
        self.assertLessEqual({'youtube', 'youtube:tab', 'TikTok', 'vm.tiktok', 'Instagram', 'instagram:user'}, loaded)
        self.assertFalse({'generic', 'web.archive:youtube', 'vimeo'} & loaded)


class FormatSelector(unittest.TestCase):
    def test_every_selector_ends_in_an_unfiltered_fallback(self):
        for ffmpeg in (None, 'ffmpeg'):
            with mock.patch.object(downloader.shutil, 'which', return_value=ffmpeg):
                selector = downloader._format_selector(downloader.DownloadJob('u', 'f', False, '720p', Path('.')))
            self.assertTrue(selector.endswith('/best'), selector)
            self.assertIn('[height<=720]', selector)


class ExistingOutput(unittest.TestCase):
    def test_detects_any_video_container_but_not_the_other_kind(self):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / 'Clip.webm').write_text('x')
            self.assertEqual(downloader.existing_output(job_in(folder)).name, 'Clip.webm')
            self.assertIsNone(downloader.existing_output(job_in(folder, is_audio=True)))
            self.assertIsNone(downloader.existing_output(job_in(folder, 'otro')))


class DownloadMediaFailure(unittest.TestCase):
    """Cancelar o fallar deja intacto lo que ya había y no deja temporales."""

    def run_with_failing_ydl(self, error, cancelled=False):
        with tempfile.TemporaryDirectory() as folder:
            original = Path(folder) / 'clip.mp4'
            original.write_text('original')
            (Path(folder) / '.scripttube-stale').mkdir()
            fake = mock.MagicMock()
            fake.return_value.__enter__.return_value.extract_info.return_value = {'formats': [{}], 'title': 't'}
            fake.return_value.__enter__.return_value.process_info.side_effect = error
            cancel = threading.Event()
            if cancelled:
                cancel.set()
            with mock.patch.object(downloader.yt_dlp, 'YoutubeDL', fake), self.assertRaises(type(error)):
                downloader.download_media(job_in(folder), lambda _status: None, cancel)
            self.assertEqual(original.read_text(), 'original')
            self.assertEqual([entry.name for entry in Path(folder).iterdir()], ['clip.mp4'])

    def test_cancel_during_transfer_keeps_the_original(self):
        self.run_with_failing_ydl(downloader.DownloadCancelled())

    def test_error_keeps_the_original(self):
        self.run_with_failing_ydl(OSError('red'))


class ApiGuard(unittest.TestCase):
    def setUp(self):
        self.client = backend.app.test_client()

    def test_foreign_host_is_rejected_before_reaching_the_route(self):
        with mock.patch.object(backend.os, 'startfile', create=True) as startfile:
            response = self.client.post('/api/open', json={'kind': 'folder', 'directory': tempfile.gettempdir()},
                                        headers={'Host': 'evil.example'})
        self.assertEqual(response.status_code, 403)
        startfile.assert_not_called()

    def test_foreign_origin_is_rejected_without_token(self):
        for origin in ('http://evil.example', 'null'):
            response = self.client.post('/api/cancel', json={}, headers={'Origin': origin})
            self.assertEqual(response.status_code, 403, origin)

    def test_local_origin_is_accepted(self):
        response = self.client.post('/api/cancel', json={}, headers={'Origin': 'http://localhost:8570'})
        self.assertEqual(response.status_code, 200)

    def test_token_is_enforced_and_non_ascii_tokens_are_denied(self):
        with mock.patch.object(backend, 'API_TOKEN', 'secreto'):
            self.assertEqual(self.client.get('/api/config').status_code, 403)
            self.assertEqual(self.client.get('/api/config', headers={'X-ScriptTube-Token': 'ñ'}).status_code, 403)
            self.assertEqual(self.client.get('/api/config', headers={'X-ScriptTube-Token': 'secreto'}).status_code, 200)


class ApiOpen(unittest.TestCase):
    def setUp(self):
        self.client = backend.app.test_client()

    def open_file(self, path):
        with mock.patch.object(backend.os, 'startfile', create=True) as startfile:
            response = self.client.post('/api/open', json={'kind': 'file', 'file': str(path)})
        return response.status_code, startfile.called

    def test_opens_media_files_only(self):
        with tempfile.TemporaryDirectory() as folder:
            media = Path(folder) / 'clip.MP4'
            program = Path(folder) / 'tool.exe'
            media.write_text('x')
            program.write_text('x')
            self.assertEqual(self.open_file(media), (200, True))
            self.assertEqual(self.open_file(program), (404, False))
            self.assertEqual(self.open_file(Path(folder) / 'missing.mp3'), (404, False))
            self.assertEqual(self.open_file('clip.mp4'), (404, False))
            self.assertEqual(self.open_file(folder), (404, False))


class ApiDownload(unittest.TestCase):
    def setUp(self):
        self.client = backend.app.test_client()

    def post(self, folder, **fields):
        return self.client.post('/api/download', json={
            'url': 'https://youtu.be/x', 'filename': 'clip', 'format': 'video', 'directory': folder, **fields})

    def test_malformed_requests_get_json_errors(self):
        with tempfile.TemporaryDirectory() as folder:
            for fields in ({'filename': 123}, {'filename': ' '}, {'quality': '4K'}, {'url': 'https://evil.com'},
                           {'directory': 123}, {'directory': 'relativa'}):
                response = self.post(folder, **fields)
                self.assertEqual(response.status_code, 400, fields)
                self.assertIn('error', response.get_json(), fields)
        for kwargs in ({'json': [1]}, {'data': '{mal', 'content_type': 'application/json'}):
            response = self.client.post('/api/download', **kwargs)
            self.assertEqual(response.status_code, 400)
            self.assertIn('error', response.get_json())

    def test_existing_container_asks_for_confirmation(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(backend.manager, 'start') as start:
            (Path(folder) / 'clip.webm').write_text('x')
            self.assertEqual(self.post(folder).get_json(), {'exists': 'clip.webm'})
            start.assert_not_called()

    def test_only_one_of_many_concurrent_starts_wins(self):
        manager = backend.DownloadManager()
        release = threading.Event()
        started = []

        def slow_download(*_args):
            started.append(1)
            release.wait(5)
            return Path('clip.mp4')

        results = []
        barrier = threading.Barrier(8)

        def attempt():
            barrier.wait()
            results.append(manager.start(job_in('.')))

        with mock.patch.object(backend, 'download_media', slow_download):
            threads = [threading.Thread(target=attempt) for _ in range(8)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
            release.set()
            manager._thread.join()
        self.assertEqual(results.count(True), 1)
        self.assertEqual(len(started), 1)


if __name__ == '__main__':
    unittest.main()
