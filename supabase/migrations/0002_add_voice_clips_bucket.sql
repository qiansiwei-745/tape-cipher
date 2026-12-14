-- Mirror of applied Supabase migration: add_voice_clips_bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-clips',
  'voice-clips',
  true,
  3145728,
  array[
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/mp4',
    'audio/webm',
    'audio/ogg'
  ]
)
on conflict (id) do nothing;
