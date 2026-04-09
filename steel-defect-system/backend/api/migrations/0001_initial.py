# Generated migration for DetectionRecord

from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="DetectionRecord",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("image_path", models.CharField(max_length=512)),
                ("defect_type", models.CharField(max_length=64)),
                ("confidence", models.FloatField()),
                ("bbox", models.JSONField(default=list)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "db_table": "detection_record",
                "ordering": ["-created_at"],
            },
        ),
        migrations.AddIndex(
            model_name="detectionrecord",
            index=models.Index(fields=["defect_type"], name="detection_r_defect__idx"),
        ),
        migrations.AddIndex(
            model_name="detectionrecord",
            index=models.Index(fields=["created_at"], name="detection_r_created_idx"),
        ),
    ]
