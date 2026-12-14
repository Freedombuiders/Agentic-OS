// SINH TỰ ĐỘNG cùng migration 0004_aios_all: cột, khoá chính, cột identity, khoá duy nhất của từng bảng.
// Lớp tương thích dùng để dịch INSERT OR REPLACE và trả lastInsertRowid. Bảng thêm sau này: bổ sung tay.
export interface TableInfo {
  cols: string[];
  pk: string[];
  /** Cột trả về làm lastInsertRowid (id số nguyên, hoặc rowid). */
  identity: string;
  uniques: string[][];
  intpk: boolean;
}

export const TABLES: Record<string, TableInfo> = {
  // ---- 0012_video_templates (thêm tay) ----
  "video_templates": { "cols": ["id", "slug", "title", "category", "tags_json", "source_url", "source_platform", "source_video_path", "contact_sheet_path", "duration_sec", "aspect_ratio", "language", "analysis_status", "analyzer", "formula_summary", "visual_description", "audio_description", "narrative_json", "shots_json", "remake_recipe_json", "video_md", "report_md", "samples_json", "template_dir", "error", "created_at", "updated_at"], "pk": ["id"], "identity": "rowid", "uniques": [["slug"]], "intpk": false },
  // ---- 0013_video_library (thêm tay) ----
  "vl_channels": { "cols": ["id", "platform", "name", "handle", "url", "owner_kind", "owner_id", "created_at", "mkt_channel_id"], "pk": ["id"], "identity": "rowid", "uniques": [], "intpk": false },
  "vl_videos": { "cols": ["id", "title", "file_path", "brand_id", "source", "source_id", "note", "created_at", "updated_at"], "pk": ["id"], "identity": "rowid", "uniques": [], "intpk": false },
  "vl_video_kols": { "cols": ["video_id", "kol_id", "role", "position"], "pk": ["video_id", "kol_id"], "identity": "rowid", "uniques": [], "intpk": false },
  "vl_posts": { "cols": ["id", "video_id", "channel_id", "url", "posted_at", "views", "likes", "comments", "created_at"], "pk": ["id"], "identity": "rowid", "uniques": [["url"]], "intpk": false },
  // ---- 0011_ugc (thêm tay) ----
  "ugc_jobs": { "cols": ["id", "style", "title", "status", "brief", "source_url", "product_url", "lang", "render", "refs_json", "keyframes_json", "bot_note", "output_path", "error", "task_id", "hunt_id", "project_dir", "created_at", "updated_at"], "pk": ["id"], "identity": "rowid", "uniques": [], "intpk": false },
  "ugc_hunt": { "cols": ["id", "source", "title", "url", "image_url", "price", "commission", "revenue_7d", "creators", "has_ads", "note", "status", "created_at", "updated_at"], "pk": ["id"], "identity": "rowid", "uniques": [], "intpk": false },
  // ---- 0009_cast_pack_locations (thêm tay) ----
  "cast_images": { "cols": ["id", "cast_id", "role", "outfit", "source", "status", "score", "note", "file", "created_at"], "pk": ["id"], "identity": "rowid", "uniques": [], "intpk": false },
  "studio_locations": { "cols": ["id", "name", "description", "lighting", "palette", "notes", "images_json", "error", "created_at", "updated_at"], "pk": ["id"], "identity": "rowid", "uniques": [["name"]], "intpk": false },
  // ---- 0017_care_image_notes (thêm tay) ----
  "care_image_notes": { "cols": ["message_id", "text", "model", "error", "created_at"], "pk": ["message_id"], "identity": "rowid", "uniques": [], "intpk": false },
  // ---- 0016_care_agent_runs (thêm tay) ----
  "care_agent_runs": { "cols": ["id", "agent_id", "kind", "conversation_id", "account_id", "action", "outcome", "model", "reason", "reply_text", "blocked_json", "template_json", "input_json", "steps_json", "usage_json", "duration_ms", "error", "created_at"], "pk": ["id"], "identity": "id", "uniques": [], "intpk": true },
  // ---- 0015_care_agent_profiles (thêm tay) ----
  "care_agent_profiles": { "cols": ["agent_id", "instructions", "restricted_json", "updated_at"], "pk": ["agent_id"], "identity": "rowid", "uniques": [], "intpk": false },
  "care_agent_docs": { "cols": ["id", "agent_id", "title", "body", "position", "updated_at"], "pk": ["id"], "identity": "id", "uniques": [], "intpk": true },
  // ---- 0008_care_agents_pos (thêm tay) ----
  "care_agents": { "cols": ["id", "name", "webhook_url", "key_enc", "key_last4", "enabled", "last_called_at", "last_error", "created_at"], "pk": ["id"], "identity": "rowid", "uniques": [], "intpk": false },
  "pos_shops": { "cols": ["shop_id", "name", "auth_mode", "key_enc", "key_last4", "last_error", "checked_at", "created_at"], "pk": ["shop_id"], "identity": "rowid", "uniques": [], "intpk": false },
  // ---- 0007_care_tags_pancake (thêm tay) ----
  "care_tags": {
    "cols": [
      "id",
      "account_id",
      "source",
      "ext_id",
      "name",
      "color",
      "description",
      "archived",
      "position",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "account_id",
        "ext_id"
      ]
    ],
    "intpk": true
  },
  "care_thread_tags": {
    "cols": [
      "thread_id",
      "tag_id",
      "tagged_at"
    ],
    "pk": [
      "thread_id",
      "tag_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "care_quick_replies": {
    "cols": [
      "id",
      "account_id",
      "source",
      "ext_id",
      "shortcut",
      "topic",
      "topic_color",
      "text",
      "parts_json",
      "position",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "account_id",
        "ext_id"
      ]
    ],
    "intpk": true
  },
  "pancake_threads": {
    "cols": [
      "thread_id",
      "account_id",
      "conversation_id",
      "customer_id",
      "psid",
      "assignee_ids",
      "unread_count",
      "seen",
      "last_sent_by",
      "has_phone",
      "post_id",
      "ad_ids",
      "raw_tag_ids",
      "pk_updated_at",
      "last_customer_at",
      "version",
      "synced_at"
    ],
    "pk": [
      "thread_id"
    ],
    "identity": "rowid",
    "uniques": [
      [
        "account_id",
        "conversation_id"
      ]
    ],
    "intpk": false
  },
  "pancake_staff": {
    "cols": [
      "account_id",
      "user_id",
      "name",
      "fb_id",
      "role",
      "status",
      "updated_at"
    ],
    "pk": [
      "account_id",
      "user_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "agent_tasks": {
    "cols": [
      "id",
      "kind",
      "subject_id",
      "bot_id",
      "genbot_bot_id",
      "bot_name",
      "thread",
      "status",
      "note",
      "error",
      "content_id",
      "message",
      "created_at",
      "updated_at",
      "attempts",
      "next_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "brain_bot_access": {
    "cols": [
      "bot_id",
      "folder_id",
      "can_read",
      "can_write"
    ],
    "pk": [
      "bot_id",
      "folder_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "brain_docs": {
    "cols": [
      "id",
      "folder_id",
      "path",
      "title",
      "content",
      "mtime_ms",
      "size",
      "indexed_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "folder_id",
        "path"
      ]
    ],
    "intpk": true
  },
  "brain_links": {
    "cols": [
      "folder_id",
      "src_path",
      "dst_slug"
    ],
    "pk": [
      "folder_id",
      "src_path",
      "dst_slug"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "brain_misses": {
    "cols": [
      "id",
      "folder_id",
      "path",
      "bot_id",
      "question",
      "day",
      "at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "brain_usage": {
    "cols": [
      "folder_id",
      "path",
      "bot_id",
      "day",
      "hits",
      "misses"
    ],
    "pk": [
      "folder_id",
      "path",
      "bot_id",
      "day"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "bw_products": {
    "cols": [
      "id",
      "slug",
      "name",
      "status",
      "json",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [
      [
        "slug"
      ]
    ],
    "intpk": false
  },
  "bw_videos": {
    "cols": [
      "id",
      "title",
      "product_id",
      "color_id",
      "concept_id",
      "voice_mode",
      "brief",
      "status",
      "scenes_json",
      "clips_json",
      "final_file",
      "captioned_file",
      "qc_json",
      "lint_json",
      "note",
      "task_id",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "care_account_assignments": {
    "cols": [
      "account_id",
      "dm_bot_id",
      "dm_mode",
      "group_bot_id",
      "group_mode",
      "group_daily_cap",
      "dm_engine",
      "sdk_agent_id",
      "escalate_bot_id",
      "escalate_keywords",
      "pos_shop_id"
    ],
    "pk": [
      "account_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "care_activity": {
    "cols": [
      "id",
      "conversation_id",
      "kind",
      "reason",
      "at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "care_bot_threads": {
    "cols": [
      "conversation_id",
      "bot_db_id",
      "thread",
      "turns",
      "chars",
      "last_msg_id",
      "created_ms",
      "catalog_hash"
    ],
    "pk": [
      "conversation_id"
    ],
    "identity": "conversation_id",
    "uniques": [],
    "intpk": true
  },
  "care_conversations": {
    "cols": [
      "id",
      "thread_id",
      "ai_mode",
      "status",
      "unread",
      "needs_human",
      "note",
      "last_human_at_ms",
      "last_bot_run_ms",
      "last_customer_msg_id",
      "created_at",
      "bot_id",
      "ai_mode_override",
      "escalated_at",
      "escalated_reason"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "thread_id"
      ]
    ],
    "intpk": true
  },
  "care_drafts": {
    "cols": [
      "id",
      "conversation_id",
      "text",
      "revision",
      "status",
      "source",
      "created_at",
      "images_json"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "care_outbox": {
    "cols": [
      "id",
      "request_id",
      "conversation_id",
      "text",
      "actor",
      "state",
      "code",
      "error",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "request_id"
      ]
    ],
    "intpk": true
  },
  "cast_characters": {
    "cols": [
      "id",
      "name",
      "role",
      "look",
      "personality",
      "voice_base",
      "voice_style",
      "voice_sample",
      "notes",
      "image_file",
      "flow_project_id",
      "flow_project_url",
      "flow_project_title",
      "flow_character_name",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [
      [
        "name"
      ]
    ],
    "intpk": false
  },
  "content_audits": {
    "cols": [
      "id",
      "scope",
      "created_at",
      "status",
      "error",
      "posts",
      "data_json",
      "previous_id"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "content_topics": {
    "cols": [
      "key",
      "label",
      "definition",
      "status",
      "created_at"
    ],
    "pk": [
      "key"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "crm_activities": {
    "cols": [
      "id",
      "type",
      "body",
      "at",
      "by",
      "contact_id",
      "company_id",
      "deal_id",
      "contract_id",
      "created_at",
      "external_id"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "external_id"
      ]
    ],
    "intpk": true
  },
  "crm_companies": {
    "cols": [
      "id",
      "name",
      "tax_code",
      "industry",
      "size",
      "website",
      "phone",
      "email",
      "address",
      "owner",
      "tags",
      "notes",
      "custom",
      "external_id",
      "created_at",
      "updated_at",
      "deleted_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "external_id"
      ]
    ],
    "intpk": true
  },
  "crm_contact_links": {
    "cols": [
      "contact_id",
      "channel",
      "account_id",
      "peer_id",
      "created_at"
    ],
    "pk": [
      "channel",
      "account_id",
      "peer_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "crm_contacts": {
    "cols": [
      "id",
      "name",
      "phone",
      "phone_norm",
      "email",
      "zalo",
      "company_id",
      "position",
      "lifecycle",
      "source",
      "owner",
      "tags",
      "address",
      "birthday",
      "gender",
      "website",
      "notes",
      "custom",
      "external_id",
      "created_at",
      "updated_at",
      "deleted_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "external_id"
      ]
    ],
    "intpk": true
  },
  "crm_contracts": {
    "cols": [
      "id",
      "code",
      "title",
      "contact_id",
      "company_id",
      "deal_id",
      "seller",
      "signed_at",
      "start_at",
      "end_at",
      "value_vnd",
      "discount_vnd",
      "status",
      "notes",
      "external_id",
      "created_at",
      "updated_at",
      "deleted_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "external_id"
      ]
    ],
    "intpk": true
  },
  "crm_deals": {
    "cols": [
      "id",
      "title",
      "contact_id",
      "company_id",
      "stage",
      "value_vnd",
      "expected_close",
      "product",
      "source",
      "owner",
      "lost_reason",
      "closed_at",
      "notes",
      "position",
      "external_id",
      "created_at",
      "updated_at",
      "deleted_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "external_id"
      ]
    ],
    "intpk": true
  },
  "crm_payments": {
    "cols": [
      "id",
      "contract_id",
      "label",
      "due_date",
      "amount_vnd",
      "paid_at",
      "paid_vnd",
      "note",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "crm_settings": {
    "cols": [
      "key",
      "value"
    ],
    "pk": [
      "key"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "crm_tasks": {
    "cols": [
      "id",
      "title",
      "due_at",
      "done_at",
      "owner",
      "notes",
      "contact_id",
      "company_id",
      "deal_id",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "dream_analyses": {
    "cols": [
      "video_id",
      "status",
      "trigger",
      "step",
      "error",
      "transcript",
      "transcript_source",
      "cuts_json",
      "ocr_text",
      "result_json",
      "bot_name",
      "queued_at",
      "started_at",
      "finished_at"
    ],
    "pk": [
      "video_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "dream_channels": {
    "cols": [
      "id",
      "platform",
      "handle",
      "name",
      "url",
      "enabled",
      "median_views",
      "median_bucket",
      "last_scan_at",
      "last_error",
      "created_at",
      "followers",
      "grp",
      "hidden",
      "niche_id"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "dream_clone_picks": {
    "cols": [
      "video_id",
      "rule_id",
      "status",
      "created_at",
      "decided_at",
      "task_id"
    ],
    "pk": [
      "video_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "dream_clone_rules": {
    "cols": [
      "id",
      "name",
      "channel_ids",
      "platforms",
      "min_likes",
      "min_comments",
      "min_views",
      "min_ratio",
      "min_age_hours",
      "max_age_days",
      "video_only",
      "keywords",
      "exclude_keywords",
      "active",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "dream_hooks": {
    "cols": [
      "id",
      "video_id",
      "category",
      "formula",
      "example",
      "source_handle",
      "source_views",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "dream_ideas": {
    "cols": [
      "id",
      "video_id",
      "title",
      "summary",
      "angles_json",
      "notes",
      "status",
      "source",
      "created_at",
      "updated_at",
      "format_id",
      "eov",
      "angle",
      "last_dab",
      "rank",
      "hypothesis",
      "media",
      "brand_id",
      "channel_ids_json"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "video_id",
        "COALESCE(brand_id",
        "'')"
      ]
    ],
    "intpk": true
  },
  "dream_readings": {
    "cols": [
      "video_id",
      "bucket",
      "views"
    ],
    "pk": [
      "video_id",
      "bucket"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "dream_rules": {
    "cols": [
      "id",
      "name",
      "channel_id",
      "min_ratio",
      "min_views",
      "min_engagement",
      "max_age_days",
      "daily_limit",
      "active",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "dream_saved_filters": {
    "cols": [
      "id",
      "name",
      "query_json",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "dream_scan_runs": {
    "cols": [
      "id",
      "trigger",
      "started_at",
      "finished_at",
      "status",
      "channels_total",
      "channels_done",
      "channels_ok",
      "videos_seen",
      "errors_json"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "dream_scripts": {
    "cols": [
      "id",
      "idea_id",
      "title",
      "step",
      "topic",
      "research",
      "hooks_json",
      "chosen_hook",
      "body",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "dream_videos": {
    "cols": [
      "id",
      "channel_id",
      "title",
      "url",
      "thumbnail",
      "posted_at",
      "views",
      "likes",
      "comments",
      "captured_at",
      "ratio",
      "median",
      "age_bucket",
      "platform",
      "shares",
      "description",
      "duration_s",
      "manual",
      "is_video"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "instagram_posts": {
    "cols": [
      "id",
      "status",
      "step",
      "ig_user_id",
      "username",
      "composio_account_id",
      "kind",
      "file_path",
      "media_url",
      "caption",
      "share_to_feed",
      "fingerprint",
      "container_id",
      "media_id",
      "permalink",
      "error",
      "warnings",
      "content_id",
      "kane_job_id",
      "source",
      "created_at",
      "finished_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "kane_formats": {
    "cols": [
      "id",
      "name",
      "status",
      "media",
      "repeat_count",
      "sources_json",
      "beats_json",
      "core_drivers_json",
      "skill",
      "baseline_views",
      "gold_threshold",
      "bronze_threshold",
      "notes",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "kane_gsb": {
    "cols": [
      "id",
      "format_id",
      "video_id",
      "title",
      "url",
      "views",
      "tier",
      "eov",
      "tactics",
      "up_json",
      "down_json",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "kane_hypotheses": {
    "cols": [
      "id",
      "format_id",
      "code",
      "text",
      "evidence",
      "status",
      "lesson_path",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "kane_jobs": {
    "cols": [
      "id",
      "title",
      "idea_id",
      "format_id",
      "brand_id",
      "media",
      "skill",
      "stage",
      "steps_json",
      "video_mode",
      "after",
      "platforms_json",
      "score_json",
      "script",
      "asset_url",
      "content_id",
      "agent_task_id",
      "review_task_id",
      "publish_task_id",
      "bot_name",
      "waiting_for",
      "scheduled_at",
      "published_at",
      "tier",
      "ratio",
      "rewrites",
      "events_json",
      "intent_json",
      "created_at",
      "updated_at",
      "publish_error_at",
      "publish_tries",
      "studio_job_id",
      "channel_ids_json",
      "bundle_json",
      "bundle_at",
      "approved_hash",
      "approved_by",
      "approved_at",
      "approved_auto"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "kane_publications": {
    "cols": [
      "job_id",
      "channel_id",
      "platform",
      "status",
      "hook",
      "caption",
      "slot_at",
      "url",
      "external_id",
      "account",
      "auto",
      "posted_at",
      "error",
      "tries",
      "next_try_at",
      "h24",
      "h72",
      "d7",
      "h24_asked_at",
      "h72_asked_at",
      "d7_asked_at",
      "tier",
      "ratio"
    ],
    "pk": [
      "job_id",
      "channel_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "kt_imports": {
    "cols": [
      "id",
      "file_name",
      "source",
      "rows",
      "added",
      "date_from",
      "date_to",
      "mapping",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "kt_recurring": {
    "cols": [
      "id",
      "label",
      "direction",
      "category",
      "amount_vnd",
      "cadence",
      "day",
      "start_date",
      "end_date",
      "active",
      "created_at",
      "deleted_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "kt_reminders": {
    "cols": [
      "id",
      "payment_id",
      "contact_id",
      "level",
      "text",
      "status",
      "care_draft_id",
      "created_by",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "kt_settings": {
    "cols": [
      "id",
      "json"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "kt_transactions": {
    "cols": [
      "id",
      "date",
      "direction",
      "amount_vnd",
      "category",
      "counterparty",
      "description",
      "doc_no",
      "account",
      "source",
      "import_id",
      "crm_payment_id",
      "dedupe_key",
      "created_at",
      "deleted_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "dedupe_key"
      ]
    ],
    "intpk": true
  },
  "learn_hook_cache": {
    "cols": [
      "hash",
      "mo_dau",
      "created_at"
    ],
    "pk": [
      "hash"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "learn_lesson_log": {
    "cols": [
      "id",
      "folder_id",
      "rel_path",
      "from_state",
      "to_state",
      "actor",
      "reason",
      "at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "learn_post_index": {
    "cols": [
      "folder_id",
      "post_id",
      "rel_path",
      "created_at"
    ],
    "pk": [
      "folder_id",
      "post_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "learn_proposals": {
    "cols": [
      "id",
      "kind",
      "rel_path",
      "title",
      "from_state",
      "to_state",
      "reason",
      "payload",
      "proposed_by",
      "status",
      "created_at",
      "resolved_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "learn_weekly": {
    "cols": [
      "year",
      "week",
      "folder_id",
      "rel_path",
      "created_at"
    ],
    "pk": [
      "year",
      "week"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "linkedin_posts": {
    "cols": [
      "id",
      "post_urn",
      "url",
      "composio_account_id",
      "author_urn",
      "author_name",
      "text",
      "visibility",
      "status",
      "error",
      "content_id",
      "kane_job_id",
      "source",
      "created_at",
      "deleted_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "post_urn"
      ]
    ],
    "intpk": true
  },
  "memory_events": {
    "cols": [
      "id",
      "folder_id",
      "path",
      "action",
      "title",
      "before_text",
      "after_text",
      "by",
      "at",
      "undone_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "memory_forgotten": {
    "cols": [
      "fingerprint",
      "at"
    ],
    "pk": [
      "fingerprint"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_ad_accounts": {
    "cols": [
      "id",
      "external_id",
      "name",
      "currency",
      "timezone",
      "result_type",
      "enabled",
      "target_cpa",
      "monthly_budget",
      "last_synced_at",
      "sync_error",
      "source",
      "composio_account_id",
      "agent_mode",
      "agent_bot_id",
      "max_step_pct",
      "max_daily_budget",
      "agent_last_review_day"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_ad_actions": {
    "cols": [
      "id",
      "account_id",
      "level",
      "entity_external_id",
      "entity_name",
      "kind",
      "from_budget",
      "to_budget",
      "reason",
      "source",
      "bot_name",
      "rec_id",
      "status",
      "error",
      "created_at",
      "decided_at",
      "applied_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "mkt_ad_daily": {
    "cols": [
      "account_id",
      "level",
      "external_id",
      "day",
      "name",
      "parent_external_id",
      "parent_name",
      "status",
      "daily_budget",
      "lifetime_budget",
      "spend",
      "impressions",
      "clicks",
      "results"
    ],
    "pk": [
      "account_id",
      "level",
      "external_id",
      "day"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_ad_days": {
    "cols": [
      "account_id",
      "day",
      "closed"
    ],
    "pk": [
      "account_id",
      "day"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_ad_recs": {
    "cols": [
      "id",
      "account_id",
      "level",
      "entity_external_id",
      "entity_name",
      "action",
      "rule",
      "reason",
      "status",
      "created_at",
      "updated_at",
      "last_seen_at",
      "snoozed_until",
      "done_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "mkt_channel_daily": {
    "cols": [
      "channel_id",
      "day",
      "followers",
      "follows_gained",
      "views",
      "reach",
      "engagements"
    ],
    "pk": [
      "channel_id",
      "day"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_channel_insight": {
    "cols": [
      "channel_id",
      "days",
      "created_at",
      "summary_json",
      "actions_json"
    ],
    "pk": [
      "channel_id",
      "days",
      "created_at"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_channel_profiles": {
    "cols": [
      "channel_id",
      "topic",
      "audience",
      "pillars_json",
      "language",
      "goal",
      "persona_id",
      "look_id",
      "voice_id",
      "video_mode",
      "template_ref",
      "aspect",
      "media_json",
      "slots_json",
      "owner_id",
      "reviewer_id",
      "mode",
      "notes",
      "updated_at",
      "market"
    ],
    "pk": [
      "channel_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_channels": {
    "cols": [
      "id",
      "platform",
      "name",
      "avatar_url",
      "external_id",
      "url",
      "social_account_id",
      "inbox_id",
      "can_publish",
      "can_message",
      "status",
      "status_note",
      "enabled",
      "label",
      "last_synced_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_comment_settings": {
    "cols": [
      "channel_id",
      "enabled",
      "mode",
      "enabled_since",
      "config"
    ],
    "pk": [
      "channel_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_comments": {
    "cols": [
      "id",
      "channel_id",
      "post_id",
      "author_id",
      "author_name",
      "text",
      "created_at",
      "status",
      "step",
      "reason",
      "rule_label",
      "reply_text",
      "error",
      "seen_at",
      "decided_at",
      "sent_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_content": {
    "cols": [
      "id",
      "title",
      "body",
      "status",
      "intent_json",
      "source_json",
      "channels_json",
      "assets_json",
      "tags_json",
      "folder_id",
      "note_path",
      "created_by",
      "post_id",
      "external_post_id",
      "permalink",
      "channel_id",
      "scheduled_at",
      "published_at",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_fb_page_accounts": {
    "cols": [
      "page_id",
      "connected_account_id",
      "page_name",
      "checked_at"
    ],
    "pk": [
      "page_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_ig_accounts": {
    "cols": [
      "ig_user_id",
      "connected_account_id",
      "username",
      "checked_at"
    ],
    "pk": [
      "ig_user_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_msg_daily": {
    "cols": [
      "day",
      "platform",
      "total",
      "bot"
    ],
    "pk": [
      "day",
      "platform"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_post_analysis": {
    "cols": [
      "post_id",
      "text_hash",
      "status",
      "hook",
      "hook_type",
      "formula",
      "pillar",
      "format4a",
      "cta",
      "hook_score",
      "reason",
      "checks_json",
      "verdict",
      "error",
      "analyzed_at",
      "topic",
      "story_format",
      "tactics_json",
      "tag_v"
    ],
    "pk": [
      "post_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_post_media": {
    "cols": [
      "post_id",
      "external_ref",
      "is_vertical",
      "length_s",
      "thumb_file",
      "thumb_source_url",
      "updated_at"
    ],
    "pk": [
      "post_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_post_metrics": {
    "cols": [
      "post_id",
      "captured_at",
      "age_hours",
      "milestone",
      "views",
      "reach",
      "reactions",
      "comments",
      "shares",
      "raw_json"
    ],
    "pk": [
      "post_id",
      "captured_at"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_post_metrics_extra": {
    "cols": [
      "post_id",
      "captured_at",
      "clicks",
      "views_3s",
      "avg_watch_s",
      "plays",
      "follows",
      "raw_json"
    ],
    "pk": [
      "post_id",
      "captured_at"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_posts": {
    "cols": [
      "id",
      "channel_id",
      "channel_name",
      "platform",
      "source",
      "status",
      "post_type",
      "text",
      "permalink",
      "scheduled_at",
      "published_at",
      "error_message",
      "external_post_id",
      "sort_at",
      "title",
      "thumbnail_url",
      "media_count"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_sync": {
    "cols": [
      "part",
      "last_run_at",
      "last_ok_at",
      "last_error"
    ],
    "pk": [
      "part"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_yt_accounts": {
    "cols": [
      "channel_id",
      "connected_account_id",
      "title",
      "uploads_playlist",
      "checked_at"
    ],
    "pk": [
      "channel_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "mkt_yt_channel_daily": {
    "cols": [
      "channel_id",
      "day",
      "views",
      "minutes_watched",
      "subscribers_gained"
    ],
    "pk": [
      "channel_id",
      "day"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "niches": {
    "cols": [
      "id",
      "name",
      "description",
      "owner",
      "spacing_days",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "pancake_pages": {
    "cols": [
      "account_id",
      "page_id",
      "platform",
      "token_enc",
      "webhook_secret",
      "sweep_since_s",
      "backfill_state",
      "last_webhook_at",
      "connect_status",
      "last_error",
      "created_at",
      "auth_mode",
      "page_name",
      "role_in_page",
      "meta_synced_at",
      "meta_error"
    ],
    "pk": [
      "account_id"
    ],
    "identity": "rowid",
    "uniques": [
      [
        "page_id"
      ]
    ],
    "intpk": false
  },
  "publish_requests": {
    "cols": [
      "id",
      "brand_id",
      "channel_id",
      "platform",
      "route",
      "kane_job_id",
      "content_id",
      "request_key",
      "status",
      "provider_post_id",
      "permalink",
      "error",
      "scheduled_at",
      "text",
      "by_who",
      "created_at",
      "updated_at",
      "video_id"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [
      [
        "request_key"
      ]
    ],
    "intpk": false
  },
  "storyboard_clips": {
    "cols": [
      "job_id",
      "clip_id",
      "sheet_status",
      "sheet_file",
      "sheet_error",
      "approved_at",
      "gen_status",
      "flow_job_id",
      "video_file",
      "credits",
      "gen_error",
      "check_json",
      "verdict",
      "bot_note",
      "fixes_json",
      "updated_at"
    ],
    "pk": [
      "job_id",
      "clip_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "storyboard_jobs": {
    "cols": [
      "id",
      "title",
      "brief_json",
      "step",
      "doc_json",
      "is_template",
      "script_approved_at",
      "storyboard_approved_at",
      "final_file",
      "captioned_file",
      "captions_text",
      "task_id",
      "error",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "studio_jobs": {
    "cols": [
      "id",
      "batch_id",
      "kind",
      "template_ref",
      "template_name",
      "title",
      "content",
      "options_json",
      "source_path",
      "source_json",
      "note",
      "status",
      "task_id",
      "engine_job_id",
      "engine_status",
      "output_path",
      "preview_path",
      "bot_note",
      "error",
      "content_id",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "thumbnail_images": {
    "cols": [
      "id",
      "job_id",
      "status",
      "prompt",
      "aspect",
      "file",
      "error",
      "created_at",
      "finished_at",
      "template",
      "jpg_file"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "thumbnail_jobs": {
    "cols": [
      "id",
      "source_video_id",
      "source_title",
      "source_thumb",
      "source_file",
      "prompt",
      "use_face",
      "aspect",
      "variants",
      "task_id",
      "error",
      "created_at",
      "updated_at",
      "brief_json",
      "templates_json",
      "refs_json"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_accounts": {
    "cols": [
      "id",
      "label",
      "phone",
      "session_enc",
      "send_enabled",
      "locked_reason",
      "warmup_enabled",
      "warmup_started_at",
      "created_at",
      "display_name",
      "avatar",
      "channel"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_campaign_targets": {
    "cols": [
      "id",
      "campaign_id",
      "uid",
      "phone",
      "name",
      "state",
      "error",
      "sent_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "campaign_id",
        "phone"
      ],
      [
        "campaign_id",
        "uid"
      ]
    ],
    "intpk": true
  },
  "zalo_campaigns": {
    "cols": [
      "id",
      "name",
      "kind",
      "account_id",
      "text",
      "media_ids",
      "window_start",
      "window_end",
      "daily_cap",
      "min_delay_sec",
      "max_delay_sec",
      "skip_friends",
      "state",
      "paused_reason",
      "next_send_at",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "zalo_friends": {
    "cols": [
      "account_id",
      "uid",
      "name",
      "zalo_name",
      "avatar",
      "phone",
      "synced_at"
    ],
    "pk": [
      "account_id",
      "uid"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_group_broadcast_runs": {
    "cols": [
      "id",
      "broadcast_id",
      "scheduled_for",
      "triggered_by",
      "state",
      "total",
      "sent",
      "failed",
      "skip_reason",
      "started_at",
      "finished_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "broadcast_id",
        "scheduled_for"
      ]
    ],
    "intpk": true
  },
  "zalo_group_broadcast_targets": {
    "cols": [
      "run_id",
      "group_id",
      "group_name",
      "state",
      "sent_steps",
      "error",
      "sent_at"
    ],
    "pk": [
      "run_id",
      "group_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_group_broadcasts": {
    "cols": [
      "id",
      "name",
      "account_id",
      "text",
      "media_ids",
      "mention_all",
      "group_ids",
      "group_names",
      "schedule_kind",
      "run_at",
      "times_of_day",
      "days_of_week",
      "end_date",
      "min_delay_sec",
      "max_delay_sec",
      "state",
      "next_run_at",
      "last_run_at",
      "created_at",
      "updated_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "zalo_group_members": {
    "cols": [
      "account_id",
      "thread_id",
      "uid"
    ],
    "pk": [
      "account_id",
      "thread_id",
      "uid"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_group_scans": {
    "cols": [
      "id",
      "account_id",
      "source",
      "group_ids",
      "link",
      "state",
      "total_groups",
      "scanned_groups",
      "member_count",
      "error",
      "created_at",
      "started_at",
      "finished_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "zalo_groups": {
    "cols": [
      "account_id",
      "group_id",
      "name",
      "avatar",
      "total_member",
      "is_admin",
      "creator_id",
      "left_at",
      "synced_at"
    ],
    "pk": [
      "account_id",
      "group_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_messages": {
    "cols": [
      "id",
      "account_id",
      "thread_id",
      "ext_id",
      "sender",
      "kind",
      "text",
      "sent_at",
      "mentions_me",
      "quote_of_mine",
      "sender_name",
      "sender_uid",
      "cli_msg_id",
      "msg_type",
      "ts_ms",
      "ttl",
      "content_json",
      "quote_json",
      "media_json",
      "urgency",
      "recalled"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "account_id",
        "ext_id"
      ]
    ],
    "intpk": true
  },
  "zalo_optouts": {
    "cols": [
      "account_id",
      "thread_id",
      "created_at"
    ],
    "pk": [
      "account_id",
      "thread_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_outreach_media": {
    "cols": [
      "id",
      "filename",
      "mime",
      "size",
      "created_at"
    ],
    "pk": [
      "id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_people": {
    "cols": [
      "account_id",
      "uid",
      "name",
      "avatar",
      "updated_at"
    ],
    "pk": [
      "account_id",
      "uid"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_reactions": {
    "cols": [
      "account_id",
      "message_id",
      "reactor_uid",
      "emoji",
      "at"
    ],
    "pk": [
      "message_id",
      "reactor_uid"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_rejects": {
    "cols": [
      "account_id",
      "thread_id",
      "consecutive"
    ],
    "pk": [
      "account_id",
      "thread_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_scan_link_groups": {
    "cols": [
      "account_id",
      "group_id",
      "name",
      "link",
      "total_member"
    ],
    "pk": [
      "account_id",
      "group_id"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_scan_members": {
    "cols": [
      "account_id",
      "group_id",
      "uid",
      "name",
      "zalo_name",
      "avatar",
      "is_admin",
      "scan_id",
      "first_seen",
      "last_seen"
    ],
    "pk": [
      "account_id",
      "group_id",
      "uid"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  },
  "zalo_send_log": {
    "cols": [
      "id",
      "account_id",
      "at_ms"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [],
    "intpk": true
  },
  "zalo_threads": {
    "cols": [
      "id",
      "account_id",
      "peer_id",
      "kind",
      "name",
      "avatar",
      "phone",
      "last_message_at",
      "member_count"
    ],
    "pk": [
      "id"
    ],
    "identity": "id",
    "uniques": [
      [
        "account_id",
        "peer_id"
      ]
    ],
    "intpk": true
  },
  "zalo_usage": {
    "cols": [
      "account_id",
      "day",
      "op",
      "count"
    ],
    "pk": [
      "account_id",
      "day",
      "op"
    ],
    "identity": "rowid",
    "uniques": [],
    "intpk": false
  }
};
