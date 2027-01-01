/**
 * Claude beside the Guest inbox, through the bridge (no API key). Everything here only fills a text box
 * or shows a note: nothing is sent to a guest except by the Send button.
 */
import { runOnBridge } from './bridge';

/** A reply drafted from the SOP for the guest's last message. -> { draft, topic, sop: {docId,title,section,sectionId}|null, escalate: string|null } */
export function draftReply(input) {
  return runOnBridge('reply', input, { timeoutMs: 3 * 60 * 1000 });
}

/** Three lines for a handover. -> { asked, promised, open } */
export function summarizeThread(input) {
  return runOnBridge('summary', input, { timeoutMs: 3 * 60 * 1000 });
}
