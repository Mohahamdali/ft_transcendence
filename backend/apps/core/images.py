import io
import uuid

from django.core.files.base import ContentFile
from PIL import Image, ImageOps

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}


def clean_image(upload, max_side=1600):
    """Re-encode an uploaded picture as JPEG.

    This drops hidden data such as the GPS position phones store in photos, and
    anything in the file that is not picture data. Raises ValueError when unusable.
    """
    if upload.size > MAX_IMAGE_BYTES:
        raise ValueError("too large")
    try:
        with Image.open(upload) as source:
            if source.format not in ALLOWED_FORMATS or source.width * source.height > 50_000_000:
                raise ValueError("unsupported image")
            image = ImageOps.exif_transpose(source).convert("RGBA")
            flat = Image.new("RGB", image.size, "white")
            flat.paste(image, mask=image.getchannel("A"))
            flat.thumbnail((max_side, max_side))
            output = io.BytesIO()
            flat.save(output, "JPEG", quality=85, optimize=True)
    except ValueError:
        raise
    except Exception as error:
        raise ValueError("invalid image") from error
    return ContentFile(output.getvalue(), name=f"{uuid.uuid4().hex}.jpg")


def delete_files(files):
    """Delete stored files from a list of (storage, name) pairs."""
    for storage, name in files:
        try:
            storage.delete(name)
        except OSError:
            pass
