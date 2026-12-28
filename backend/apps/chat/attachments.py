"""Files sent in a chat. The type comes from the content, never from the browser."""
import os

from django.utils.text import get_valid_filename

from apps.core.images import MAX_IMAGE_BYTES, clean_image

MAX_FILE_BYTES = 10 * 1024 * 1024
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
ZIP_EXTENSIONS = {".zip", ".docx", ".xlsx", ".pptx"}
TEXT_EXTENSIONS = {".txt", ".csv", ".md"}


def _content_matches(extension, upload):
    upload.seek(0)
    head = upload.read(12)
    upload.seek(0)
    if extension == ".pdf":
        return head.startswith(b"%PDF-")
    if extension in ZIP_EXTENSIONS:
        return head.startswith(b"PK\x03\x04")
    if extension == ".mp4":
        return head[4:8] == b"ftyp"
    if extension == ".mp3":
        return head.startswith(b"ID3") or (len(head) > 1 and head[0] == 0xFF and head[1] & 0xE0 == 0xE0)
    if extension in TEXT_EXTENSIONS:
        content = upload.read()
        upload.seek(0)
        try:
            content.decode("utf-8")
        except UnicodeDecodeError:
            return False
        return b"\x00" not in content
    return False


def prepare_attachment(upload):
    """Returns the message fields for an upload. Raises ValueError("size" or "type")."""
    if not upload.size or upload.size > MAX_FILE_BYTES:
        raise ValueError("size")
    name = os.path.basename(upload.name.replace("\\", "/"))
    extension = os.path.splitext(name)[1].lower()
    if extension in IMAGE_EXTENSIONS:
        if upload.size > MAX_IMAGE_BYTES:
            raise ValueError("size")
        try:
            content = clean_image(upload)
        except ValueError as error:
            raise ValueError("type") from error
        kind, name = "image", f"{os.path.splitext(name)[0]}.jpg"
    elif _content_matches(extension, upload):
        content, kind = upload, "video" if extension == ".mp4" else "file"
        content.name = get_valid_filename(f"file{extension}")
    else:
        raise ValueError("type")
    stem, extension = os.path.splitext(name)
    return {
        "attachment": content,
        "attachment_name": f"{stem[:150]}{extension}",
        "attachment_size": content.size,
        "attachment_kind": kind,
    }
