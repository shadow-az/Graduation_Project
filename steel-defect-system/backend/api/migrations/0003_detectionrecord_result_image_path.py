# Generated migration: add result_image_path for saved image with bboxes

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0002_rename_detection_r_defect__idx_detection_r_defect__df73d2_idx_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="detectionrecord",
            name="result_image_path",
            field=models.CharField(blank=True, max_length=512, null=True),
        ),
    ]
