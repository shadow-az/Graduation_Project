from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0007_detectionbatch_detectionrecord_batch_detectionimage_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="detectionrecord",
            name="detection_image",
            field=models.ForeignKey(
                blank=True,
                help_text="所属检测图片汇总。",
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="defects",
                to="api.detectionimage",
            ),
        ),
        migrations.RunSQL(
            sql=(
                "UPDATE detection_record "
                "SET detection_image_id = ("
                "SELECT di.id FROM detection_image di "
                "WHERE di.image_path = detection_record.image_path "
                "AND COALESCE(di.result_image_path, '') = COALESCE(detection_record.result_image_path, '') "
                "AND COALESCE(di.user_id, 0) = COALESCE(detection_record.user_id, 0) "
                "ORDER BY di.id ASC "
                "LIMIT 1"
                ") "
                "WHERE detection_image_id IS NULL;"
            ),
            reverse_sql=migrations.RunSQL.noop,
        ),
        migrations.RemoveConstraint(
            model_name="recordbookitem",
            name="uniq_recordbook_user_record",
        ),
        migrations.AddField(
            model_name="recordbookitem",
            name="image",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="record_book_items",
                to="api.detectionimage",
            ),
        ),
        migrations.RunSQL(
            sql=(
                "UPDATE record_book_item "
                "SET image_id = ("
                "SELECT detection_image_id FROM detection_record dr "
                "WHERE dr.id = record_book_item.record_id"
                ") "
                "WHERE image_id IS NULL;"
            ),
            reverse_sql=migrations.RunSQL.noop,
        ),
        migrations.RunSQL(
            sql="DELETE FROM record_book_item WHERE image_id IS NULL;",
            reverse_sql=migrations.RunSQL.noop,
        ),
        migrations.AlterField(
            model_name="recordbookitem",
            name="image",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="record_book_items",
                to="api.detectionimage",
            ),
        ),
        migrations.RemoveField(
            model_name="recordbookitem",
            name="record",
        ),
        migrations.AddConstraint(
            model_name="recordbookitem",
            constraint=models.UniqueConstraint(fields=("user", "image"), name="uniq_recordbook_user_image"),
        ),
    ]
