import { Paperclip, Download } from 'lucide-react';
import { buildAttachmentUrl } from '../api/client.js';

export function AttachmentList({ attachments = [] }) {
  if (!attachments.length) return null;
  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {attachments.map((att) => {
        const url = buildAttachmentUrl(att.id);
        const isImg = att.mime_type?.startsWith('image/');
        return (
          <a key={att.id} href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-obsidian-800 px-2.5 py-1.5 text-xs hover:border-teal-400 transition max-w-xs">
            {isImg ? <img src={url} alt={att.original_name} className="h-8 w-8 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0" /> : <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
            <span className="truncate font-medium text-slate-800 dark:text-slate-200">{att.original_name}</span>
            <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </a>
        );
      })}
    </div>
  );
}
