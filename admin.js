import { jsPDF } from 'jspdf';
import { supabase, supabaseConfigured } from './supabase-client.js';
import { getAssistantReply } from './lib/assistant.js';
import { ASSISTANT_BENCHMARK, createEvaluationReport } from './lib/assistant-evaluation.js';
import { buildKnowledgeAnswer, getKnowledgeSearchQuery } from './lib/assistant-knowledge.js';

document.addEventListener('DOMContentLoaded', () => {
  const setupNotice = document.getElementById('admin-setup-notice');
  const accessNotice = document.getElementById('admin-access-notice');
  const workspace = document.getElementById('admin-workspace');
  const bookingList = document.getElementById('admin-bookings');
  const detail = document.getElementById('admin-detail');
  const emptySelection = document.getElementById('admin-empty-selection');
  const status = document.getElementById('admin-status');
  const estimateForm = document.getElementById('estimate-form');
  const invoiceForm = document.getElementById('invoice-form');
  const paymentForm = document.getElementById('payment-form');
  const deliverableForm = document.getElementById('deliverable-form');
  const messageForm = document.getElementById('admin-message-form');
  const messages = document.getElementById('admin-messages');
  const contactStatus = document.getElementById('admin-contact-status');
  const contactList = document.getElementById('admin-contact-list');
  const contactPerson = document.getElementById('admin-contact-person');
  const contactTranscript = document.getElementById('admin-contact-transcript');
  const contactReplyForm = document.getElementById('admin-contact-reply');
  const contactReplyInput = document.getElementById('admin-contact-reply-input');
  const memberStatus = document.getElementById('admin-members-status');
  const memberList = document.getElementById('admin-member-list');
  const memberDetail = document.getElementById('admin-member-detail');
  const memberSearchForm = document.getElementById('admin-member-search');
  const memberSearchInput = document.getElementById('admin-member-search-input');
  const memberMessageForm = document.getElementById('admin-member-message-form');
  const memberMessageInput = document.getElementById('admin-member-message');
  const assistantEvaluationStatus = document.getElementById('assistant-evaluation-status');
  const assistantEvaluationResults = document.getElementById('assistant-evaluation-results');
  const runAssistantEvaluation = document.getElementById('run-assistant-evaluation');
  const knowledgeStatus = document.getElementById('knowledge-status');
  const knowledgeStats = document.getElementById('knowledge-stats');
  const knowledgeProgress = document.getElementById('knowledge-learning-progress');
  const knowledgeProgressFill = document.getElementById('knowledge-progress-fill');
  const knowledgeProgressLabel = document.getElementById('knowledge-progress-label');
  const knowledgeProgressDetail = document.getElementById('knowledge-progress-detail');
  const knowledgeProgressSteps = [...document.querySelectorAll('[data-knowledge-step]')];
  const knowledgeNoteForm = document.getElementById('knowledge-note-form');
  const knowledgeNoteId = document.getElementById('knowledge-note-id');
  const knowledgeNoteTitle = document.getElementById('knowledge-note-title');
  const knowledgeNoteVisibility = document.getElementById('knowledge-note-visibility');
  const knowledgeNoteFile = document.getElementById('knowledge-note-file');
  const knowledgeNoteContent = document.getElementById('knowledge-note-content');
  const knowledgeNoteList = document.getElementById('knowledge-note-list');
  const knowledgeGapList = document.getElementById('knowledge-gap-list');
  const cancelKnowledgeEdit = document.getElementById('cancel-knowledge-edit');
  const ownerAssistantForm = document.getElementById('owner-assistant-form');
  const ownerAssistantQuestion = document.getElementById('owner-assistant-question');
  const ownerAssistantTranscript = document.getElementById('owner-assistant-transcript');
  const ownerPosterStatus = document.getElementById('owner-posters-status');
  const ownerPosterGrid = document.getElementById('owner-posters-grid');
  const ownerPosterMoreButton = document.getElementById('load-more-owner-posters');
  let session = null;
  let isOwner = false;
  let ownerPosterOffset = 0;
  let ownerPosterLoadedCount = 0;
  let ownerPosterLoading = false;
  let ownerPosterRequestId = 0;
  const ownerPosterPageSize = 48;
  let activeBooking = null;
  let bookingRows = [];
  let messageChannel = null;
  let contactThreads = [];
  let activeContactUserId = null;
  let contactChannel = null;
  let memberRows = [];
  let activeMemberId = null;
  let memberOffset = 0;
  const memberPageSize = 100;

  const setStatus = (message, isError = false) => {
    status.textContent = message;
    status.classList.toggle('is-error', isError);
  };

  const appendText = (parent, tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = text;
    parent.appendChild(element);
    return element;
  };

  const getWhatsAppNumber = (phone, country = '') => {
    const value = String(phone || '').trim();
    const digits = value.replace(/\D/g, '');
    let internationalNumber = '';
    if (value.startsWith('+')) internationalNumber = digits;
    else if (value.startsWith('00')) internationalNumber = digits.slice(2);
    else if (country.toUpperCase() === 'KE' && digits.startsWith('0')) internationalNumber = `254${digits.slice(1)}`;
    else if (country.toUpperCase() === 'KE' && digits.startsWith('254')) internationalNumber = digits;
    else if (country.toUpperCase() === 'KE' && digits.length === 9) internationalNumber = `254${digits}`;
    return internationalNumber.length >= 8 && internationalNumber.length <= 15 ? internationalNumber : '';
  };

  const renderAssistantEvaluation = (report) => {
    assistantEvaluationResults.replaceChildren();

    const summary = appendText(assistantEvaluationResults, 'div', 'admin-stats assistant-evaluation-summary', '');
    const score = appendText(summary, 'div', 'admin-stat', '');
    appendText(score, 'strong', '', `${report.passRate}%`);
    appendText(score, 'span', '', `FAQ coverage pass rate · ${report.passed} of ${report.total} checks`);

    const assessedAt = new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
      .format(new Date(report.generatedAt));
    appendText(assistantEvaluationResults, 'p', 'assistant-evaluation-time', `Assessment run ${assessedAt}`);

    const topics = appendText(assistantEvaluationResults, 'section', 'assistant-evaluation-topics', '');
    appendText(topics, 'h2', '', 'Results by topic');
    const topicGrid = appendText(topics, 'div', 'assistant-evaluation-topic-grid', '');
    report.topics.forEach((topic) => {
      const card = appendText(topicGrid, 'div', 'assistant-evaluation-topic', '');
      appendText(card, 'strong', '', topic.topic);
      appendText(card, 'span', '', `${topic.passRate}% · ${topic.passed}/${topic.total} checks`);
    });

    const failures = report.results.filter((result) => !result.passed);
    if (failures.length) {
      const section = appendText(assistantEvaluationResults, 'section', 'assistant-evaluation-failures', '');
      appendText(section, 'h2', '', 'Questions to review');
      const list = appendText(section, 'ul', '', '');
      failures.forEach((failure) => {
        const item = appendText(list, 'li', '', '');
        appendText(item, 'strong', '', `${failure.topic}: ${failure.question}`);
        appendText(item, 'span', '', `Check for: ${failure.missing.join(', ')}`);
      });
    } else {
      appendText(assistantEvaluationResults, 'p', 'assistant-evaluation-success', 'All checks passed in this assessment.');
    }
  };

  const setAssistantEvaluationStatus = (message, isError = false) => {
    assistantEvaluationStatus.textContent = message;
    assistantEvaluationStatus.classList.toggle('is-error', isError);
  };

  const setKnowledgeStatus = (message, isError = false) => {
    knowledgeStatus.textContent = message;
    knowledgeStatus.classList.toggle('is-error', isError);
  };

  const setKnowledgeProgress = (step, label, detail) => {
    knowledgeProgress.setAttribute('aria-valuenow', String(step));
    knowledgeProgress.setAttribute('aria-valuetext', label);
    knowledgeProgressFill.style.width = `${step / 4 * 100}%`;
    knowledgeProgressLabel.textContent = label;
    knowledgeProgressDetail.textContent = detail;
    knowledgeProgressSteps.forEach((item) => {
      const itemStep = Number(item.dataset.knowledgeStep);
      item.classList.toggle('is-complete', itemStep < step);
      item.classList.toggle('is-current', itemStep === step);
      if (itemStep === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
  };

  const resetKnowledgeNoteForm = () => {
    knowledgeNoteForm.reset();
    knowledgeNoteId.value = '';
    knowledgeNoteFile.dataset.sourceName = '';
    cancelKnowledgeEdit.hidden = true;
  };

  const renderKnowledgeStats = (notes, gaps) => {
    knowledgeStats.replaceChildren();
    const activeNotes = notes.filter((note) => note.is_active);
    const publicNotes = activeNotes.filter((note) => note.visibility === 'public').length;
    const internalNotes = activeNotes.length - publicNotes;
    const stats = [
      [activeNotes.length, 'Active knowledge items'],
      [publicNotes, 'Public items'],
      [gaps.filter((gap) => gap.status === 'open').length, 'Open visitor questions'],
      [ASSISTANT_BENCHMARK.length, 'Scripted FAQ checks']
    ];
    stats.forEach(([value, label]) => {
      const card = appendText(knowledgeStats, 'div', 'admin-stat', '');
      appendText(card, 'strong', '', String(value));
      appendText(card, 'span', '', label);
    });
    if (activeNotes.length) {
      setKnowledgeProgress(
        4,
        'Saved knowledge is searchable',
        `${publicNotes} active public and ${internalNotes} active internal ${activeNotes.length === 1 ? 'item is' : 'items are'} stored. M100 retrieves matching content; its model and IQ do not change.`
      );
    } else {
      setKnowledgeProgress(
        0,
        'No active notes yet',
        'Built-in FAQ answers are still available. Save an active note to add searchable company knowledge.'
      );
    }
  };

  const renderKnowledgeNotes = (notes) => {
    knowledgeNoteList.replaceChildren();
    if (!notes.length) {
      appendText(knowledgeNoteList, 'p', 'account-empty-note', 'No notes yet. Add one above to give the assistant more verified information.');
      return;
    }

    notes.forEach((note) => {
      const card = appendText(knowledgeNoteList, 'article', 'knowledge-note-card', '');
      appendText(card, 'h3', '', note.title);
      appendText(card, 'p', 'knowledge-note-meta', `${note.visibility} · ${note.is_active ? 'active' : 'archived'} · updated ${formatDate(note.updated_at)}`);
      if (note.source_name) appendText(card, 'p', 'knowledge-note-meta', `Text imported from ${note.source_name}`);
      appendText(card, 'p', 'knowledge-note-preview', note.content.slice(0, 360));
      const actions = appendText(card, 'div', 'admin-approval', '');
      const edit = appendText(actions, 'button', 'button-ghost', 'Edit');
      edit.type = 'button';
      edit.addEventListener('click', () => {
        knowledgeNoteId.value = note.id;
        knowledgeNoteTitle.value = note.title;
        knowledgeNoteVisibility.value = note.visibility;
        knowledgeNoteContent.value = note.content;
        knowledgeNoteFile.dataset.sourceName = note.source_name || '';
        cancelKnowledgeEdit.hidden = false;
        setKnowledgeProgress(1, 'Edit draft', 'Your saved note is unchanged until you save these edits.');
        knowledgeNoteTitle.focus();
        setKnowledgeStatus(`Editing “${note.title}”.`);
      });

      const archive = appendText(actions, 'button', 'button-ghost', note.is_active ? 'Archive' : 'Restore');
      archive.type = 'button';
      archive.addEventListener('click', async () => {
        archive.disabled = true;
        const { error } = await supabase.from('assistant_knowledge')
          .update({ is_active: !note.is_active, updated_at: new Date().toISOString() })
          .eq('id', note.id);
        archive.disabled = false;
        if (error) {
          setKnowledgeStatus(`Could not update note: ${error.message}`, true);
          return;
        }
        setKnowledgeStatus(note.is_active ? 'Note archived. It is no longer used in answers.' : 'Note restored.');
        await loadOwnerKnowledge();
      });
    });
  };

  const renderKnowledgeGaps = (gaps) => {
    knowledgeGapList.replaceChildren();
    if (!gaps.length) {
      appendText(knowledgeGapList, 'p', 'account-empty-note', 'No unanswered visitor topics have been recorded.');
      return;
    }

    gaps.forEach((gap) => {
      const card = appendText(knowledgeGapList, 'article', 'knowledge-note-card', '');
      appendText(card, 'p', 'knowledge-note-preview', gap.question);
      appendText(card, 'p', 'knowledge-note-meta', `${gap.status} · ${new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(gap.created_at))}`);
      if (gap.status !== 'answered') {
        const resolve = appendText(card, 'button', 'button-ghost', gap.status === 'open' ? 'Mark answered' : 'Reopen');
        resolve.type = 'button';
        resolve.addEventListener('click', async () => {
          resolve.disabled = true;
          const nextStatus = gap.status === 'open' ? 'answered' : 'open';
          const { error } = await supabase.from('assistant_knowledge_gaps')
            .update({ status: nextStatus, updated_at: new Date().toISOString() })
            .eq('id', gap.id);
          resolve.disabled = false;
          if (error) {
            setKnowledgeStatus(`Could not update visitor topic: ${error.message}`, true);
            return;
          }
          setKnowledgeStatus(nextStatus === 'answered' ? 'Topic marked answered.' : 'Topic reopened.');
          await loadOwnerKnowledge();
        });
      } else {
        const reopen = appendText(card, 'button', 'button-ghost', 'Reopen');
        reopen.type = 'button';
        reopen.addEventListener('click', async () => {
          reopen.disabled = true;
          const { error } = await supabase.from('assistant_knowledge_gaps')
            .update({ status: 'open', updated_at: new Date().toISOString() })
            .eq('id', gap.id);
          reopen.disabled = false;
          if (error) {
            setKnowledgeStatus(`Could not reopen visitor topic: ${error.message}`, true);
            return;
          }
          setKnowledgeStatus('Topic reopened.');
          await loadOwnerKnowledge();
        });
      }
    });
  };

  const loadOwnerKnowledge = async () => {
    if (!isOwner) return;
    setKnowledgeStatus('Loading owner knowledge…');
    const [notesResult, gapsResult] = await Promise.all([
      supabase.from('assistant_knowledge')
        .select('id, title, content, visibility, is_active, source_name, created_at, updated_at')
        .order('updated_at', { ascending: false })
        .limit(500),
      supabase.from('assistant_knowledge_gaps')
        .select('id, question, status, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(200)
    ]);
    if (notesResult.error) {
      setKnowledgeStatus(`Could not load notes: ${notesResult.error.message}`, true);
      return false;
    }
    if (gapsResult.error) {
      setKnowledgeStatus(`Could not load visitor topics: ${gapsResult.error.message}`, true);
      return false;
    }
    const notes = notesResult.data || [];
    const gaps = gapsResult.data || [];
    renderKnowledgeStats(notes, gaps);
    renderKnowledgeNotes(notes);
    renderKnowledgeGaps(gaps);
    setKnowledgeStatus('Knowledge notes and visitor questions are up to date.');
    return true;
  };

  const setOwnerPosterStatus = (message, isError = false) => {
    ownerPosterStatus.textContent = message;
    ownerPosterStatus.classList.toggle('is-error', isError);
  };

  const resetOwnerPosterGallery = () => {
    ownerPosterRequestId += 1;
    ownerPosterLoading = false;
    ownerPosterOffset = 0;
    ownerPosterLoadedCount = 0;
    ownerPosterGrid.replaceChildren();
    ownerPosterMoreButton.hidden = true;
    ownerPosterMoreButton.disabled = false;
    setOwnerPosterStatus('');
  };

  const renderOwnerPosters = (posters) => {
    posters.forEach((poster) => {
      const card = document.createElement('article');
      card.className = 'overview-card owner-poster-card';
      const posterUrl = supabase.storage.from('christmas-posters').getPublicUrl(poster.poster_path).data.publicUrl;
      const link = document.createElement('a');
      link.className = 'owner-poster-image-link';
      link.href = posterUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', `Open poster for ${poster.recipient_name}`);
      const image = document.createElement('img');
      image.src = posterUrl;
      image.alt = `Poster for ${poster.recipient_name}`;
      image.loading = 'lazy';
      link.appendChild(image);
      card.appendChild(link);

      const caption = document.createElement('div');
      caption.className = 'owner-poster-caption';
      appendText(caption, 'h2', '', `For ${poster.recipient_name}`);
      appendText(caption, 'p', '', `From ${poster.sender_name}`);
      const createdAt = document.createElement('time');
      createdAt.dateTime = poster.created_at;
      createdAt.textContent = new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date(poster.created_at));
      caption.appendChild(createdAt);
      card.appendChild(caption);
      ownerPosterGrid.appendChild(card);
    });
  };

  const loadOwnerPosters = async ({ reset = false } = {}) => {
    if (!isOwner || !session?.user || ownerPosterLoading) return;
    if (reset) resetOwnerPosterGallery();

    const requestId = ownerPosterRequestId;
    const requestUserId = session.user.id;
    ownerPosterLoading = true;
    ownerPosterMoreButton.disabled = true;
    setOwnerPosterStatus('Loading generated posters…');
    try {
      const { data, error } = await supabase.rpc('owner_list_christmas_posters', {
        p_limit: ownerPosterPageSize + 1,
        p_offset: ownerPosterOffset
      });
      if (requestId !== ownerPosterRequestId || !isOwner || session?.user.id !== requestUserId) return;
      if (error) {
        setOwnerPosterStatus(`Could not load generated posters: ${error.message}`, true);
        return;
      }
      if (!Array.isArray(data)) {
        setOwnerPosterStatus('Could not load generated posters: the server returned an invalid response.', true);
        return;
      }

      const page = data.slice(0, ownerPosterPageSize);
      renderOwnerPosters(page);
      ownerPosterOffset += page.length;
      ownerPosterLoadedCount += page.length;
      const hasMore = data.length > ownerPosterPageSize;
      ownerPosterMoreButton.hidden = !hasMore;
      if (!ownerPosterLoadedCount) {
        appendText(ownerPosterGrid, 'p', 'owner-poster-empty', 'No saved posters yet.');
        setOwnerPosterStatus('No generated posters to show.');
      } else {
        const loaded = `${ownerPosterLoadedCount} poster${ownerPosterLoadedCount === 1 ? '' : 's'}`;
        setOwnerPosterStatus(hasMore ? `Loaded ${loaded}.` : `All saved posters loaded (${loaded}).`);
      }
    } catch (error) {
      if (requestId === ownerPosterRequestId && isOwner && session?.user.id === requestUserId) {
        setOwnerPosterStatus(
          `Could not load generated posters: ${error instanceof Error ? error.message : 'Please try again.'}`,
          true
        );
      }
    } finally {
      if (requestId === ownerPosterRequestId) {
        ownerPosterLoading = false;
        ownerPosterMoreButton.disabled = false;
      }
    }
  };

  const appendOwnerAssistantMessage = (text, sender) => {
    const message = appendText(ownerAssistantTranscript, 'article', `conversation-message ${sender}`, '');
    appendText(message, 'span', 'conversation-sender', sender === 'from-customer' ? 'You' : 'M100');
    appendText(message, 'p', '', text);
    ownerAssistantTranscript.scrollTop = ownerAssistantTranscript.scrollHeight;
  };

  const renderAccessNotice = (title, message, action) => {
    accessNotice.replaceChildren();
    appendText(accessNotice, 'span', 'console-eyebrow', 'Secure staff workspace');
    appendText(accessNotice, 'h1', 'console-access-title', title);
    appendText(accessNotice, 'p', 'console-access-copy', message);
    if (action) {
      const link = document.createElement('a');
      link.className = 'button';
      link.href = action.href;
      link.textContent = action.label;
      accessNotice.appendChild(link);
    }
  };

  const showAuthFailure = (error) => {
    const details = error instanceof Error ? error.message : 'An unexpected sign-in error occurred.';
    renderAccessNotice('Could not verify staff access', `Please refresh and try again. Details: ${details}`);
    accessNotice.hidden = false;
    workspace.hidden = true;
  };

  const formatDate = (value) => value
    ? new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium' }).format(new Date(`${value.slice(0, 10)}T12:00:00`))
    : 'To be agreed';

  const formatMoney = (value) => new Intl.NumberFormat('en-KE', {
    style: 'currency', currency: 'KES', maximumFractionDigits: 0
  }).format(value);

  const isVoiceRequest = (booking) => {
    const brief = String(booking?.brief || '');
    const format = String(booking?.project_format || '');
    return format.toLowerCase().includes('voice') || /voice message|voice note|callback/i.test(brief);
  };

  const getVoiceUrl = (booking) => {
    const brief = String(booking?.brief || '');
    const matches = [...brief.matchAll(/https?:\/\/[^\s)]+/gi)];
    return matches.find((entry) => /\.(webm|mp3|wav|ogg|m4a|aac)(?:[?#].*)?$/i.test(entry[0]))?.[0]
      || matches[0]?.[0]
      || '';
  };

  const getVoiceNoteText = (booking) => {
    const brief = String(booking?.brief || '');
    const cleaned = brief
      .replace(/Audio link:\s*https?:\/\/[^\s]+/gi, '')
      .replace(/Voice message recorded for callback\.?\s*Phone:\s*[^.]+\.?/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned || 'Customer left a voice note for a callback.';
  };

  const renderVoiceNote = (booking) => {
    const summary = document.getElementById('admin-booking-summary');
    const voiceCard = document.createElement('div');
    voiceCard.className = 'admin-voice-note';
    appendText(voiceCard, 'h4', '', 'Voice callback note');

    const noteText = getVoiceNoteText(booking);
    appendText(voiceCard, 'p', 'admin-voice-note-copy', noteText);

    const audioUrl = getVoiceUrl(booking);
    if (audioUrl) {
      const audio = document.createElement('audio');
      audio.controls = true;
      audio.preload = 'metadata';
      audio.src = audioUrl;
      audio.setAttribute('aria-label', 'Customer voice note playback');
      voiceCard.appendChild(audio);
    }

    const callbackPhoneText = booking.contact_phone || String(booking?.brief || '').match(/Phone:\s*([0-9+\s()-]+)/i)?.[1]?.trim() || '';
    if (callbackPhoneText) {
      const callLink = document.createElement('a');
      callLink.href = `tel:${callbackPhoneText.replace(/\s+/g, '')}`;
      callLink.className = 'admin-call-link';
      callLink.textContent = `Call back ${callbackPhoneText}`;
      voiceCard.appendChild(callLink);
    }

    summary.appendChild(voiceCard);
  };

  const makeDocumentNumber = (booking, kind) => `OG-${booking.reference}-${kind}-${Date.now().toString(36).toUpperCase()}`;

  const createPdfBlob = ({ booking, type, docNumber, amount, dueDate, paymentReference, paymentDate }) => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const margin = 18;
    const usableWidth = pageWidth - margin * 2;
    let y = 25;
    const titles = { estimate: 'ESTIMATED QUOTE', invoice: 'INVOICE', receipt: 'PAYMENT RECEIPT' };
    const writeLabel = (label, value) => {
      pdf.setFont('helvetica', 'bold');
      pdf.text(label, margin, y);
      pdf.setFont('helvetica', 'normal');
      const lines = pdf.splitTextToSize(String(value || '-'), usableWidth - 42);
      pdf.text(lines, margin + 42, y);
      y += Math.max(7, lines.length * 5);
    };

    pdf.setFillColor(15, 107, 92);
    pdf.rect(0, 0, pageWidth, 5, 'F');
    pdf.setTextColor(11, 79, 68);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(16);
    pdf.text('ONCHARI GROUP', margin, y);
    pdf.setFontSize(10);
    pdf.text(titles[type], pageWidth - margin, y, { align: 'right' });
    y += 7;
    pdf.setTextColor(80, 90, 96);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text('Utawala, Nairobi, Kenya · oncharigroup@gmail.com · +254 750 600 715', margin, y);
    y += 14;
    pdf.setDrawColor(220, 226, 222);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 10;
    pdf.setTextColor(26, 29, 35);
    pdf.setFontSize(10);
    writeLabel('DOCUMENT NO.', docNumber);
    writeLabel('BOOKING REF.', booking.reference);
    writeLabel('ISSUED', new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium' }).format(new Date()));
    writeLabel('CUSTOMER', booking.contact_name);
    writeLabel('EMAIL / PHONE', `${booking.contact_email || '-'} · ${booking.contact_phone}`);
    writeLabel('SERVICE', booking.service);
    writeLabel('PROJECT', booking.project_title || booking.service);
    writeLabel('PREFERRED DATE', formatDate(booking.preferred_date));
    if (type === 'estimate') writeLabel('VALID UNTIL', formatDate(dueDate));
    if (type === 'invoice') writeLabel('PAYMENT DUE', formatDate(dueDate));
    if (type === 'receipt') {
      writeLabel('PAYMENT REF.', paymentReference);
      writeLabel('PAYMENT DATE', formatDate(paymentDate));
    }
    y += 4;
    pdf.setFont('helvetica', 'bold');
    pdf.text('PROJECT SCOPE', margin, y);
    y += 6;
    pdf.setFont('helvetica', 'normal');
    const scopeLines = pdf.splitTextToSize(booking.brief, usableWidth);
    pdf.text(scopeLines, margin, y);
    y += scopeLines.length * 5 + 12;
    pdf.setDrawColor(220, 226, 222);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 11;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.text(`TOTAL: ${formatMoney(amount)}`, pageWidth - margin, y, { align: 'right' });
    y += 14;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(80, 90, 96);
    const note = type === 'estimate'
      ? 'Estimate only. Work and dates are confirmed after written acceptance and invoice.'
      : type === 'invoice'
        ? 'Please contact Onchari Group if any invoice detail needs correction.'
        : 'Payment recorded by Onchari Group staff. Keep this receipt for your records.';
    const noteLines = pdf.splitTextToSize(note, usableWidth);
    pdf.text(noteLines, margin, y);
    return pdf.output('blob');
  };

  const uploadPdf = async (ownerId, bookingId, docNumber, blob) => {
    const path = `${ownerId}/${bookingId}/${docNumber}.pdf`;
    const { error } = await supabase.storage.from('customer-documents').upload(path, blob, {
      contentType: 'application/pdf',
      upsert: false
    });
    if (error) throw error;
    return path;
  };

  const renderDocumentHistory = () => {
    const container = document.getElementById('admin-document-history');
    container.replaceChildren();
    appendText(container, 'h4', '', 'Issued documents');
    if (!activeBooking.documents?.length) {
      appendText(container, 'p', 'account-empty-note', 'No estimate or invoice has been issued yet.');
      return;
    }
    activeBooking.documents.forEach((item) => {
      const label = `${item.doc_type.toUpperCase()} · ${item.doc_number} · ${formatMoney(item.amount)} · ${item.status}`;
      appendText(container, 'p', 'admin-document-row', label);
    });
  };

  let activeFilter = 'all';
  const filterStatuses = ['all', 'requested', 'approved', 'quoted', 'quote_accepted', 'invoiced', 'paid', 'in_progress', 'completed', 'declined', 'cancelled'];

  const showPanel = (name) => {
    document.querySelectorAll('.console-panel').forEach((panel) => { panel.hidden = panel.id !== `panel-${name}`; });
    document.querySelectorAll('.console-tab').forEach((tab) => {
      const selected = tab.dataset.panel === name;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
  };
  const consoleTabs = [...document.querySelectorAll('.console-tab')];
  consoleTabs.forEach((tab) => {
    tab.addEventListener('click', () => showPanel(tab.dataset.panel));
    tab.addEventListener('keydown', (event) => {
      const visibleTabs = consoleTabs.filter((item) => !item.hidden);
      const index = visibleTabs.indexOf(tab);
      const nextIndex = event.key === 'ArrowRight'
        ? (index + 1) % visibleTabs.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + visibleTabs.length) % visibleTabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? visibleTabs.length - 1
              : -1;
      if (nextIndex < 0) return;
      event.preventDefault();
      visibleTabs[nextIndex].focus();
      showPanel(visibleTabs[nextIndex].dataset.panel);
    });
  });

  const setCount = (id, value) => {
    const badge = document.getElementById(id);
    badge.textContent = String(value);
    badge.hidden = !value;
  };

  const renderOverview = () => {
    const pending = bookingRows.filter((b) => b.status === 'requested');
    setCount('tab-bookings-count', pending.length);
    const pendingBox = document.getElementById('overview-pending');
    pendingBox.replaceChildren();
    if (!pending.length) appendText(pendingBox, 'p', 'account-empty-note', 'Nothing waiting. You are all caught up.');
    pending.slice(0, 5).forEach((booking) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'admin-booking-button';
      appendText(button, 'strong', '', booking.project_title || booking.service);
      appendText(button, 'span', '', `${booking.contact_name} \u00b7 ${formatDate(booking.preferred_date)}`);
      button.addEventListener('click', () => { showPanel('bookings'); selectBooking(booking); });
      pendingBox.appendChild(button);
    });
    const openChats = chatSessions.filter((chat) => chat.followup?.status !== 'followed_up');
    setCount('tab-chats-count', openChats.length);
    setCount('tab-contact-count', contactThreads.reduce((total, thread) => total + thread.unread, 0));
    const chatBox = document.getElementById('overview-chats');
    chatBox.replaceChildren();
    if (!openChats.length) appendText(chatBox, 'p', 'account-empty-note', 'No chats waiting for follow-up.');
    openChats.slice(0, 5).forEach((chat) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'admin-booking-button';
      appendText(button, 'strong', '', chat.name || chat.contact || chat.title);
      appendText(button, 'span', '', chat.contact || chat.title);
      button.addEventListener('click', () => { showPanel('chats'); activeChat = chat; renderChatList(); renderChatDetail(); });
      chatBox.appendChild(button);
    });
  };

  const renderStats = () => {
    renderOverview();
    const stats = document.getElementById('admin-stats');
    stats.replaceChildren();
    const paidTotal = bookingRows.flatMap((b) => b.documents || [])
      .filter((d) => d.doc_type === 'invoice' && d.status === 'paid')
      .reduce((sum, d) => sum + Number(d.amount), 0);
    [
      ['Total bookings', bookingRows.length],
      ['Awaiting approval', bookingRows.filter((b) => b.status === 'requested').length],
      ['In progress', bookingRows.filter((b) => ['approved', 'quoted', 'quote_accepted', 'invoiced', 'paid', 'in_progress'].includes(b.status)).length],
      ['Completed', bookingRows.filter((b) => b.status === 'completed').length],
      ['Revenue received', formatMoney(paidTotal)]
    ].forEach(([label, value]) => {
      const box = document.createElement('div');
      box.className = 'admin-stat';
      appendText(box, 'strong', '', String(value));
      appendText(box, 'span', '', label);
      stats.appendChild(box);
    });
    const filters = document.getElementById('admin-filters');
    filters.replaceChildren();
    filterStatuses.forEach((value) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = value.replaceAll('_', ' ');
      button.classList.toggle('is-active', value === activeFilter);
      button.addEventListener('click', () => { activeFilter = value; renderBookingList(); });
      filters.appendChild(button);
    });
  };

  const setBookingStatus = async (status) => {
    const { error } = await supabase.from('bookings').update({ status, updated_at: new Date().toISOString() }).eq('id', activeBooking.id);
    if (error) {
      setStatus(`Could not update booking: ${error.message}`, true);
      return;
    }
    setStatus(`Booking marked ${status.replaceAll('_', ' ')}.`);
    await loadBookings();
  };

  const renderApproval = () => {
    const box = document.getElementById('admin-approval');
    box.replaceChildren();
    const actions = {
      requested: [['Approve request', 'approved', 'button'], ['Decline', 'declined', 'button-ghost']],
      approved: [['Mark in progress', 'in_progress', 'button-ghost'], ['Cancel', 'cancelled', 'button-ghost']],
      paid: [['Mark in progress', 'in_progress', 'button-ghost']],
      in_progress: [['Mark completed', 'completed', 'button']],
      declined: [['Reopen', 'requested', 'button-ghost']],
      cancelled: [['Reopen', 'requested', 'button-ghost']]
    }[activeBooking.status] || [];
    actions.forEach(([label, status, cls]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = cls;
      button.textContent = label;
      button.addEventListener('click', async () => {
        button.disabled = true;
        await setBookingStatus(status);
      });
      box.appendChild(button);
    });
  };

  const renderBookingList = () => {
    renderStats();
    bookingList.replaceChildren();
    const visibleRows = activeFilter === 'all' ? bookingRows : bookingRows.filter((b) => b.status === activeFilter);
    if (!visibleRows.length) {
      appendText(bookingList, 'p', 'account-empty-note', 'No booking requests here.');
      return;
    }
    visibleRows.forEach((booking) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `admin-booking-button${activeBooking?.id === booking.id ? ' is-active' : ''}`;
      const title = appendText(button, 'strong', '', booking.project_title || booking.service);
      title.title = booking.project_title || booking.service;
      appendText(button, 'span', '', `${booking.contact_name} · ${booking.service}`);
      appendText(button, 'span', 'booking-status-pill', booking.status.replaceAll('_', ' '));
      button.addEventListener('click', () => selectBooking(booking));
      bookingList.appendChild(button);
    });
  };

  const selectBooking = async (booking) => {
    activeBooking = booking;
    renderBookingList();
    emptySelection.hidden = true;
    detail.hidden = false;
    document.getElementById('admin-booking-summary').replaceChildren();
    const summary = document.getElementById('admin-booking-summary');
    appendText(summary, 'span', 'booking-step-label', `${booking.reference} · ${booking.status.replaceAll('_', ' ')}`);
    appendText(summary, 'h3', '', booking.project_title || booking.service);
    appendText(summary, 'p', '', `${booking.contact_name} · ${booking.contact_email} · ${booking.contact_phone}`);
    appendText(summary, 'p', '', `${booking.service} · ${formatDate(booking.preferred_date)} · ${booking.preferred_time} · ${booking.project_format}`);
    if (isVoiceRequest(booking)) {
      renderVoiceNote(booking);
    } else {
      appendText(summary, 'p', 'admin-brief', booking.brief);
    }
    renderDocumentHistory();

    const hasAcceptedEstimate = booking.documents?.some((item) => item.doc_type === 'estimate' && item.status === 'accepted');
    const activeEstimate = booking.documents?.some((item) => item.doc_type === 'estimate' && item.status !== 'void');
    const invoice = booking.documents?.find((item) => item.doc_type === 'invoice' && item.status === 'issued');
    const isPaid = booking.documents?.some((item) => item.doc_type === 'invoice' && item.status === 'paid');
    estimateForm.hidden = Boolean(activeEstimate);
    invoiceForm.hidden = !hasAcceptedEstimate || Boolean(invoice) || isPaid;
    paymentForm.hidden = !invoice;
    document.getElementById('invoice-amount').value = hasAcceptedEstimate
      ? String(booking.documents.find((item) => item.doc_type === 'estimate' && item.status === 'accepted').amount)
      : '';
    document.getElementById('invoice-due-date').value = invoice?.due_at || '';
    renderApproval();
    const { data: profile } = await supabase.from('profiles').select('display_name, username, phone, avatar_path').eq('id', booking.owner_id).maybeSingle();
    const customer = document.getElementById('admin-customer');
    customer.replaceChildren();
    appendText(customer, 'span', 'booking-step-label', 'Customer account');
    const line = document.createElement('div');
    line.className = 'admin-customer-line';
    if (profile?.avatar_path) {
      const image = document.createElement('img');
      image.alt = '';
      image.src = supabase.storage.from('avatars').getPublicUrl(profile.avatar_path).data.publicUrl;
      line.appendChild(image);
    }
    appendText(line, 'span', '', `${profile?.display_name || booking.contact_name}${profile?.username ? ` (@${profile.username})` : ''} · ${profile?.phone || booking.contact_phone}`);
    if (profile?.phone) appendText(line, 'span', 'verified-tick', '✓').title = 'Phone number added';
    customer.appendChild(line);
    const orderCount = bookingRows.filter((b) => b.owner_id === booking.owner_id).length;
    appendText(customer, 'p', '', `${orderCount} booking${orderCount === 1 ? '' : 's'} with Onchari Group`);
    document.getElementById('admin-conversation-title').textContent = profile?.display_name
      ? `Project conversation · ${profile.display_name}`
      : 'Project conversation';
    await renderMessages();
    if (messageChannel) await supabase.removeChannel(messageChannel);
    messageChannel = supabase.channel(`staff-messages-${booking.id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'booking_messages', filter: `booking_id=eq.${booking.id}`
      }, renderMessages)
      .subscribe();
  };

  const loadBookings = async () => {
    setStatus('Loading booking requests…');
    const { data, error } = await supabase
      .from('bookings')
      .select('id, owner_id, reference, service, project_title, business, preferred_date, preferred_time, project_format, brief, contact_name, contact_email, contact_phone, status, created_at, documents(id, doc_number, doc_type, status, amount, currency, due_at, file_path, payment_reference, paid_at)')
      .order('created_at', { ascending: false });
    if (error) {
      setStatus(`Could not load bookings: ${error.message}`, true);
      return;
    }
    bookingRows = data || [];
    if (activeBooking) activeBooking = bookingRows.find((item) => item.id === activeBooking.id) || null;
    renderBookingList();
    setStatus(`${bookingRows.length} booking${bookingRows.length === 1 ? '' : 's'} loaded.`);
    if (activeBooking) await selectBooking(activeBooking);
  };

  const renderMessages = async () => {
    if (!activeBooking) return;
    const { data, error } = await supabase.from('booking_messages')
      .select('id, sender_id, sender_role, body, created_at')
      .eq('booking_id', activeBooking.id)
      .order('created_at', { ascending: true });
    messages.replaceChildren();
    if (error) {
      appendText(messages, 'p', 'account-empty-note', error.message);
      return;
    }
    if (!data.length) appendText(messages, 'p', 'account-empty-note', 'No messages yet.');
    data.forEach((message) => {
      const item = document.createElement('article');
      item.className = `conversation-message ${message.sender_role === 'staff' ? 'from-staff' : 'from-customer'}`;
      appendText(item, 'span', 'conversation-sender', message.sender_role === 'staff' ? 'Onchari Group' : 'Customer');
      appendText(item, 'p', '', message.body);
      appendText(item, 'time', '', new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(message.created_at)));
      messages.appendChild(item);
    });
    messages.scrollTop = messages.scrollHeight;
  };

  const insertDocument = async ({ type, amount, dueDate, paymentReference, paymentDate }) => {
    const kind = type === 'estimate' ? 'EST' : 'INV';
    const docNumber = type === 'receipt'
      ? `${paymentForm.dataset.invoiceNumber}-R`
      : makeDocumentNumber(activeBooking, kind);
    const blob = createPdfBlob({
      booking: activeBooking,
      type,
      docNumber,
      amount,
      dueDate,
      paymentReference,
      paymentDate
    });
    const path = await uploadPdf(activeBooking.owner_id, activeBooking.id, docNumber, blob);

    if (type === 'receipt') {
      const { data: receiptId, error } = await supabase.rpc('record_invoice_payment', {
        p_invoice_id: paymentForm.dataset.invoiceId,
        p_payment_reference: paymentReference,
        p_paid_at: new Date(`${paymentDate}T12:00:00`).toISOString()
      });
      if (error) {
        await supabase.storage.from('customer-documents').remove([path]);
        throw error;
      }
      const { error: updateError } = await supabase.from('documents').update({ file_path: path }).eq('id', receiptId);
      if (updateError) throw updateError;
      return;
    }

    const { error } = await supabase.from('documents').insert({
      booking_id: activeBooking.id,
      owner_id: activeBooking.owner_id,
      doc_number: docNumber,
      doc_type: type,
      status: 'issued',
      amount,
      currency: 'KES',
      due_at: dueDate || null,
      file_path: path
    });
    if (error) {
      await supabase.storage.from('customer-documents').remove([path]);
      throw error;
    }
    const nextStatus = type === 'estimate' ? 'quoted' : 'invoiced';
    await supabase.from('bookings').update({ status: nextStatus }).eq('id', activeBooking.id);
  };

  const renderSession = async (currentSession) => {
    session = currentSession;
    isOwner = false;
    document.getElementById('tab-knowledge').hidden = true;
    document.getElementById('tab-posters').hidden = true;
    resetOwnerPosterGallery();
    if (!session?.user) {
      renderAccessNotice(
        'Staff sign-in required',
        'Sign in with an authorized staff account to manage bookings, customer messages, and project updates.',
        { label: 'Sign in to your account', href: 'account.html' }
      );
      accessNotice.hidden = false;
      workspace.hidden = true;
      return;
    }
    const { data: profile, error } = await supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle();
    if (error) {
      renderAccessNotice('Could not verify staff access', `Please try again. Details: ${error.message}`);
      accessNotice.hidden = false;
      workspace.hidden = true;
      return;
    }
    if (!['staff', 'owner'].includes(profile?.role)) {
      renderAccessNotice(
        'Staff access only',
        'This workspace is restricted to Onchari Group staff accounts.'
      );
      accessNotice.hidden = false;
      workspace.hidden = true;
      return;
    }
    isOwner = profile.role === 'owner';
    document.getElementById('tab-knowledge').hidden = !isOwner;
    document.getElementById('tab-posters').hidden = !isOwner;
    accessNotice.hidden = true;
    workspace.hidden = false;
    await loadBookings();
    await loadChats(activeChat?.id);
    await loadContactInbox(activeContactUserId);
    await loadMembers();
    subscribeContactInbox();
    if (isOwner) await Promise.all([loadOwnerKnowledge(), loadOwnerPosters()]);
  };

  const createDocument = (type, amount, dueDate, paymentReference, paymentDate) => insertDocument({ type, amount, dueDate, paymentReference, paymentDate });

  const issueDocument = async (type) => {
    if (!activeBooking) return;
    const form = type === 'estimate' ? estimateForm : invoiceForm;
    if (!form.reportValidity()) return;
    const amount = Number(form.querySelector('input[type="number"]').value);
    const dueDate = form.querySelector('input[type="date"]').value;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    setStatus(`Creating ${type} PDF…`);
    try {
      await createDocument(type, amount, dueDate);
      setStatus(`${type === 'estimate' ? 'Estimated quote' : 'Invoice'} issued and saved to the customer account.`);
      await loadBookings();
    } catch (error) {
      setStatus(`Could not issue ${type}: ${error.message}`, true);
    } finally {
      submit.disabled = false;
    }
  };

  estimateForm.addEventListener('submit', (event) => { event.preventDefault(); issueDocument('estimate'); });
  invoiceForm.addEventListener('submit', (event) => { event.preventDefault(); issueDocument('invoice'); });

  paymentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!paymentForm.reportValidity() || !activeBooking) return;
    const invoice = activeBooking.documents?.find((item) => item.doc_type === 'invoice' && item.status === 'issued');
    if (!invoice) {
      setStatus('An issued invoice is required before recording payment.', true);
      return;
    }
    paymentForm.dataset.invoiceId = invoice.id;
    paymentForm.dataset.invoiceNumber = invoice.doc_number;
    paymentForm.dataset.invoiceAmount = invoice.amount;
    const submit = paymentForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    setStatus('Verify the payment reference, then recording payment and creating the receipt PDF…');
    const paymentReference = document.getElementById('verified-payment-reference').value.trim();
    const paymentDate = document.getElementById('verified-payment-date').value;
    try {
      await createDocument('receipt', invoice.amount, '', paymentReference, paymentDate);
      setStatus('Payment recorded and receipt PDF saved to the customer account.');
      await loadBookings();
    } catch (error) {
      setStatus(`Could not record payment: ${error.message}`, true);
    } finally {
      submit.disabled = false;
    }
  });

  deliverableForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!deliverableForm.reportValidity() || !activeBooking) return;
    const file = document.getElementById('deliverable-file').files[0];
    const title = document.getElementById('deliverable-title').value.trim();
    const description = document.getElementById('deliverable-description').value.trim();
    const submit = deliverableForm.querySelector('button[type="submit"]');
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
    const path = `${activeBooking.owner_id}/${activeBooking.id}/${Date.now()}-${safeName}`;
    submit.disabled = true;
    setStatus('Uploading deliverable…');
    const { error: uploadError } = await supabase.storage.from('customer-deliverables').upload(path, file, { upsert: false });
    if (uploadError) {
      setStatus(`Could not upload file: ${uploadError.message}`, true);
      submit.disabled = false;
      return;
    }
    const { error } = await supabase.from('deliverables').insert({
      booking_id: activeBooking.id,
      owner_id: activeBooking.owner_id,
      title,
      description: description || null,
      file_path: path,
      uploaded_by: session.user.id
    });
    if (error) {
      await supabase.storage.from('customer-deliverables').remove([path]);
      setStatus(`Could not share file: ${error.message}`, true);
    } else {
      setStatus('Deliverable uploaded to the customer account.');
      deliverableForm.reset();
      await loadBookings();
    }
    submit.disabled = false;
  });

  messageForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = document.getElementById('admin-message').value.trim();
    if (!body || !activeBooking || !session) return;
    const { error } = await supabase.from('booking_messages').insert({
      booking_id: activeBooking.id,
      owner_id: activeBooking.owner_id,
      sender_id: session.user.id,
      sender_role: 'staff',
      body
    });
    if (error) setStatus(`Could not send reply: ${error.message}`, true);
    else {
      document.getElementById('admin-message').value = '';
      await renderMessages();
    }
  });

  let chatSessions = [];
  let activeChat = null;

  const renderChatList = () => {
    renderOverview();
    const list = document.getElementById('admin-chat-list');
    list.replaceChildren();
    if (!chatSessions.length) {
      appendText(list, 'p', 'account-empty-note', 'No assistant chats yet.');
      return;
    }
    chatSessions.forEach((chat) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `admin-booking-button${activeChat?.id === chat.id ? ' is-active' : ''}`;
      appendText(button, 'strong', '', chat.name || chat.contact || chat.title);
      appendText(button, 'span', '', `${chat.title} \u00b7 ${chat.messages.length} messages \u00b7 ${new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(chat.last))}`);
      appendText(button, 'span', 'booking-status-pill', chat.followup?.status === 'followed_up' ? 'followed up' : 'open');
      button.addEventListener('click', () => { activeChat = chat; renderChatList(); renderChatDetail(); });
      list.appendChild(button);
    });
  };

  const renderChatDetail = () => {
    const transcript = document.getElementById('admin-chat-transcript');
    const form = document.getElementById('admin-chat-followup');
    transcript.replaceChildren();
    document.getElementById('admin-chat-contact').replaceChildren();
    form.hidden = !activeChat;
    if (!activeChat) return;
    const contactBox = document.getElementById('admin-chat-contact');
    contactBox.replaceChildren();
    appendText(contactBox, 'span', 'booking-step-label', 'Visitor contact');
    appendText(contactBox, 'h3', '', activeChat.name || 'Name not given');
    if (activeChat.contact) {
      const actions = document.createElement('div');
      actions.className = 'admin-member-actions';
      if (activeChat.contact.includes('@')) {
        const emailLink = document.createElement('a');
        emailLink.className = 'button-ghost';
        emailLink.textContent = `Email ${activeChat.contact}`;
        emailLink.href = `mailto:${encodeURIComponent(activeChat.contact)}`;
        actions.appendChild(emailLink);
      } else {
        const phoneLink = document.createElement('a');
        phoneLink.className = 'button-ghost';
        phoneLink.textContent = `Call ${activeChat.contact}`;
        const phoneNumber = activeChat.contact.replace(/[^\d+]/g, '');
        phoneLink.href = `tel:${phoneNumber}`;
        actions.appendChild(phoneLink);
        const textLink = document.createElement('a');
        textLink.className = 'button-ghost';
        textLink.textContent = 'Text';
        textLink.href = `sms:${phoneNumber}`;
        actions.appendChild(textLink);
        const whatsappNumber = getWhatsAppNumber(activeChat.contact);
        if (whatsappNumber) {
          const whatsappLink = document.createElement('a');
          whatsappLink.className = 'button-ghost';
          whatsappLink.textContent = 'WhatsApp';
          whatsappLink.href = `https://wa.me/${whatsappNumber}`;
          whatsappLink.target = '_blank';
          whatsappLink.rel = 'noopener noreferrer';
          actions.appendChild(whatsappLink);
        }
      }
      contactBox.appendChild(actions);
    } else {
      appendText(contactBox, 'p', '', 'No contact left.');
    }
    activeChat.messages.forEach((message) => {
      const item = document.createElement('article');
      item.className = `conversation-message ${message.sender === 'assistant' ? 'from-staff' : 'from-customer'}`;
      appendText(item, 'span', 'conversation-sender', message.sender === 'assistant' ? 'Assistant' : (activeChat.name || 'Visitor'));
      appendText(item, 'p', '', message.body);
      appendText(item, 'time', '', new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(message.created_at)));
      transcript.appendChild(item);
    });
    document.getElementById('chat-note').value = activeChat.followup?.note || '';
    document.getElementById('chat-toggle-followed').textContent = activeChat.followup?.status === 'followed_up' ? 'Reopen' : 'Mark followed up';
  };

  const saveFollowup = async (status) => {
    const note = document.getElementById('chat-note').value.trim() || null;
    const { error } = await supabase.from('chat_followups').upsert({
      session_id: activeChat.id,
      status: status || activeChat.followup?.status || 'open',
      note,
      updated_at: new Date().toISOString()
    });
    if (error) {
      setStatus(`Could not save follow-up: ${error.message}`, true);
      return;
    }
    setStatus('Chat follow-up saved.');
    await loadChats(activeChat.id);
  };

  const loadChats = async (keepId) => {
    const { data, error } = await supabase.from('chat_logs')
      .select('id, session_id, user_id, sender, body, page, created_at, visitor_name, visitor_contact')
      .order('created_at', { ascending: false })
      .limit(2000);
    if (error) {
      document.getElementById('admin-chat-list').replaceChildren();
      appendText(document.getElementById('admin-chat-list'), 'p', 'account-empty-note', `Could not load chats: ${error.message}`);
      return;
    }
    const { data: followups } = await supabase.from('chat_followups').select('session_id, status, note');
    const userIds = [...new Set(data.map((row) => row.user_id).filter(Boolean))];
    const { data: profiles } = userIds.length
      ? await supabase.from('profiles').select('id, display_name').in('id', userIds)
      : { data: [] };
    const groups = new Map();
    [...data].reverse().forEach((row) => {
      if (!groups.has(row.session_id)) groups.set(row.session_id, { id: row.session_id, messages: [], user_id: row.user_id });
      const group = groups.get(row.session_id);
      group.messages.push(row);
      group.last = row.created_at;
      if (row.user_id) group.user_id = row.user_id;
      if (row.visitor_name) group.visitorName = row.visitor_name;
      if (row.visitor_contact) group.contact = row.visitor_contact;
    });
    chatSessions = [...groups.values()].map((group) => {
      const first = group.messages.find((m) => m.sender === 'visitor');
      return {
        ...group,
        title: (first?.body || group.messages[0].body).slice(0, 60),
        name: group.visitorName || profiles?.find((p) => p.id === group.user_id)?.display_name || '',
        followup: followups?.find((f) => f.session_id === group.id)
      };
    }).sort((a, b) => new Date(b.last) - new Date(a.last));
    activeChat = chatSessions.find((chat) => chat.id === keepId) || null;
    renderChatList();
    renderChatDetail();
  };

  const setContactStatus = (message, isError = false) => {
    contactStatus.textContent = message;
    contactStatus.classList.toggle('is-error', isError);
  };

  const renderContactDetail = () => {
    const activeThread = contactThreads.find((thread) => thread.user_id === activeContactUserId);
    contactPerson.replaceChildren();
    contactTranscript.replaceChildren();
    contactReplyForm.hidden = !activeThread;
    if (!activeThread) {
      appendText(contactPerson, 'p', 'account-empty-note', 'Select a conversation to view and reply.');
      return;
    }

    appendText(contactPerson, 'span', 'booking-step-label', 'Contact message');
    appendText(contactPerson, 'h3', '', activeThread.name || 'Customer');
    if (activeThread.email) {
      const email = document.createElement('a');
      email.href = `mailto:${activeThread.email}`;
      email.textContent = activeThread.email;
      contactPerson.appendChild(email);
    } else {
      appendText(contactPerson, 'p', '', 'Email unavailable');
    }

    activeThread.messages.forEach((message) => {
      const item = document.createElement('article');
      item.className = `conversation-message ${message.sender_role === 'staff' ? 'from-staff' : 'from-customer'}`;
      appendText(item, 'span', 'conversation-sender', message.sender_role === 'staff' ? 'Onchari Group' : (activeThread.name || 'Customer'));
      appendText(item, 'p', '', message.body);
      appendText(item, 'time', '', new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date(message.created_at)));
      contactTranscript.appendChild(item);
    });
    contactTranscript.scrollTop = contactTranscript.scrollHeight;
  };

  const renderContactList = () => {
    contactList.replaceChildren();
    if (!contactThreads.length) {
      appendText(contactList, 'p', 'account-empty-note', 'No contact messages yet.');
      renderContactDetail();
      return;
    }

    contactThreads.forEach((thread) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `admin-booking-button${activeContactUserId === thread.user_id ? ' is-active' : ''}`;
      appendText(button, 'strong', '', thread.name || thread.email || 'Customer');
      appendText(button, 'span', '', `${thread.email || 'Email unavailable'} · ${thread.messages[thread.messages.length - 1].body.slice(0, 64)}`);
      appendText(button, 'span', 'booking-status-pill', thread.unread ? `${thread.unread} new` : `${thread.messages.length} messages`);
      button.addEventListener('click', () => {
        activeContactUserId = thread.user_id;
        renderContactList();
        renderContactDetail();
        markContactMessagesRead(thread.user_id);
      });
      contactList.appendChild(button);
    });
    renderContactDetail();
  };

  const loadContactInbox = async (keepUserId) => {
    const { data, error } = await supabase.from('contact_messages')
      .select('id, user_id, sender_id, sender_role, body, customer_email, customer_read_at, staff_read_at, created_at')
      .order('created_at', { ascending: true })
      .limit(3000);
    if (error) {
      setContactStatus(`Could not load contact messages: ${error.message}`, true);
      contactThreads = [];
      activeContactUserId = null;
      contactList.replaceChildren();
      appendText(contactList, 'p', 'account-empty-note', 'Contact messages are unavailable.');
      renderOverview();
      return;
    }

    const userIds = [...new Set(data.map((row) => row.user_id))];
    const { data: profiles, error: profileError } = userIds.length
      ? await supabase.from('profiles').select('id, display_name').in('id', userIds)
      : { data: [], error: null };
    if (profileError) setContactStatus(`Could not load customer names: ${profileError.message}`, true);
    else setContactStatus('');

    const groups = new Map();
    data.forEach((row) => {
      if (!groups.has(row.user_id)) groups.set(row.user_id, { user_id: row.user_id, messages: [], unread: 0, email: '' });
      const thread = groups.get(row.user_id);
      thread.messages.push(row);
      if (row.sender_role === 'customer') {
        thread.email = row.customer_email || thread.email;
        if (!row.staff_read_at) thread.unread += 1;
      }
    });
    contactThreads = [...groups.values()].map((thread) => ({
      ...thread,
      name: profiles?.find((profile) => profile.id === thread.user_id)?.display_name || ''
    })).sort((a, b) => new Date(b.messages[b.messages.length - 1].created_at) - new Date(a.messages[a.messages.length - 1].created_at));
    activeContactUserId = contactThreads.some((thread) => thread.user_id === keepUserId) ? keepUserId : null;
    renderContactList();
    renderOverview();
  };

  const setMemberStatus = (message, isError = false) => {
    memberStatus.textContent = message;
    memberStatus.classList.toggle('is-error', isError);
  };

  const getMemberName = (member) => member.display_name || member.email?.split('@')[0] || 'New member';

  const renderMemberDetail = () => {
    const member = memberRows.find((row) => row.member_id === activeMemberId);
    memberDetail.replaceChildren();
    memberMessageForm.hidden = !member;
    if (!member) {
      appendText(memberDetail, 'p', 'account-empty-note', 'Choose a member to view their details and send a message.');
      return;
    }

    appendText(memberDetail, 'span', 'booking-step-label', 'Registered member');
    appendText(memberDetail, 'h3', '', getMemberName(member));
    if (member.username) appendText(memberDetail, 'p', '', `@${member.username}`);
    appendText(memberDetail, 'p', '', member.email || 'Email address not available');
    appendText(memberDetail, 'p', '', member.phone || 'Phone number not available');
    appendText(memberDetail, 'p', '', `Joined ${new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium' }).format(new Date(member.joined_at))}`);

    const actions = document.createElement('div');
    actions.className = 'admin-member-actions';
    if (member.email) {
      const emailLink = document.createElement('a');
      emailLink.className = 'button-ghost';
      emailLink.href = `mailto:${encodeURIComponent(member.email)}`;
      emailLink.textContent = 'Email';
      actions.appendChild(emailLink);
    }
    if (member.phone) {
      const phoneLink = document.createElement('a');
      phoneLink.className = 'button-ghost';
      phoneLink.href = `tel:${member.phone.replace(/[^\d+]/g, '')}`;
      phoneLink.textContent = 'Call';
      actions.appendChild(phoneLink);
      const textLink = document.createElement('a');
      textLink.className = 'button-ghost';
      textLink.href = `sms:${member.phone.replace(/[^\d+]/g, '')}`;
      textLink.textContent = 'Text';
      actions.appendChild(textLink);

      const whatsappNumber = getWhatsAppNumber(member.phone, member.country);
      if (whatsappNumber) {
        const whatsappLink = document.createElement('a');
        whatsappLink.className = 'button-ghost';
        whatsappLink.href = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hi ${getMemberName(member)}, this is Onchari Group. I'm following up with you.`)}`;
        whatsappLink.target = '_blank';
        whatsappLink.rel = 'noopener noreferrer';
        whatsappLink.textContent = 'WhatsApp';
        actions.appendChild(whatsappLink);
      }
    }
    if (actions.childElementCount) memberDetail.appendChild(actions);
    memberDetail.appendChild(memberMessageForm);
  };

  const renderMemberList = () => {
    memberList.replaceChildren();
    if (!memberRows.length) {
      appendText(memberList, 'p', 'account-empty-note', 'No members match this search.');
      renderMemberDetail();
      return;
    }

    memberRows.forEach((member) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `admin-booking-button${activeMemberId === member.member_id ? ' is-active' : ''}`;
      appendText(button, 'strong', '', getMemberName(member));
      appendText(button, 'span', '', `${member.email || 'Email unavailable'} · ${member.phone || 'Phone unavailable'}`);
      button.addEventListener('click', () => {
        activeMemberId = member.member_id;
        memberMessageInput.value = '';
        renderMemberList();
        renderMemberDetail();
      });
      memberList.appendChild(button);
    });
    renderMemberDetail();
  };

  const loadMembers = async (append = false) => {
    const offset = append ? memberOffset : 0;
    setMemberStatus('Loading registered members…');
    const { data, error } = await supabase.rpc('staff_list_members', {
      p_search: memberSearchInput.value.trim(),
      p_limit: memberPageSize,
      p_offset: offset
    });
    if (error) {
      if (!append) {
        memberRows = [];
        activeMemberId = null;
        renderMemberList();
      }
      document.getElementById('admin-members-load-more').hidden = true;
      setMemberStatus(`Could not load members: ${error.message}. Check that the staff member directory migration has been applied.`, true);
      return;
    }

    const rows = data || [];
    memberRows = append ? [...memberRows, ...rows] : rows;
    memberOffset = memberRows.length;
    if (!memberRows.some((member) => member.member_id === activeMemberId)) activeMemberId = null;
    document.getElementById('admin-members-load-more').hidden = rows.length < memberPageSize;
    renderMemberList();
    setMemberStatus(`${memberRows.length} member${memberRows.length === 1 ? '' : 's'} loaded${rows.length === memberPageSize ? '. Load more to see older members.' : '.'}`);
  };

  const markContactMessagesRead = async (userId) => {
    const { error } = await supabase.from('contact_messages')
      .update({ staff_read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('sender_role', 'customer')
      .is('staff_read_at', null);
    if (error) {
      setContactStatus(`Could not mark messages read: ${error.message}`, true);
      return;
    }
    await loadContactInbox(userId);
  };

  const subscribeContactInbox = () => {
    if (contactChannel) supabase.removeChannel(contactChannel);
    contactChannel = supabase
      .channel('staff-contact-inbox')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'contact_messages'
      }, async () => {
        await loadContactInbox(activeContactUserId);
        const contactPanel = document.getElementById('panel-contact');
        if (activeContactUserId && !contactPanel.hidden) await markContactMessagesRead(activeContactUserId);
      })
      .subscribe();
  };

  memberSearchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    activeMemberId = null;
    loadMembers();
  });
  document.getElementById('refresh-members').addEventListener('click', () => loadMembers());
  document.getElementById('admin-members-load-more').addEventListener('click', () => loadMembers(true));

  memberMessageForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const member = memberRows.find((row) => row.member_id === activeMemberId);
    const body = memberMessageInput.value.trim();
    if (!member || !body || !session) return;

    const submitButton = memberMessageForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    setMemberStatus(`Sending a message to ${getMemberName(member)}…`);
    const { error } = await supabase.from('contact_messages').insert({
      user_id: member.member_id,
      sender_id: session.user.id,
      sender_role: 'staff',
      body
    });
    submitButton.disabled = false;
    if (error) {
      setMemberStatus(`Could not send message: ${error.message}`, true);
      return;
    }

    memberMessageInput.value = '';
    await loadContactInbox(member.member_id);
    showPanel('contact');
    setContactStatus(`Message sent to ${getMemberName(member)} in their Contact inbox.`);
  });

  contactReplyForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = contactReplyInput.value.trim();
    if (!body || !activeContactUserId || !session) return;
    const submitButton = contactReplyForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    setContactStatus('Sending reply…');
    const { error } = await supabase.from('contact_messages').insert({
      user_id: activeContactUserId,
      sender_id: session.user.id,
      sender_role: 'staff',
      body
    });
    submitButton.disabled = false;
    if (error) {
      setContactStatus(`Could not send reply: ${error.message}`, true);
      return;
    }
    contactReplyInput.value = '';
    setContactStatus('Reply sent.');
    await loadContactInbox(activeContactUserId);
  });
  document.getElementById('refresh-contact-inbox').addEventListener('click', () => loadContactInbox(activeContactUserId));
  document.getElementById('refresh-knowledge').addEventListener('click', loadOwnerKnowledge);
  document.getElementById('refresh-owner-posters').addEventListener('click', () => loadOwnerPosters({ reset: true }));
  ownerPosterMoreButton.addEventListener('click', () => loadOwnerPosters());
  cancelKnowledgeEdit.addEventListener('click', async () => {
    resetKnowledgeNoteForm();
    await loadOwnerKnowledge();
  });
  knowledgeNoteFile.addEventListener('change', async () => {
    const file = knowledgeNoteFile.files?.[0];
    if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
      knowledgeNoteFile.value = '';
      setKnowledgeProgress(0, 'File not accepted', 'Choose a .txt or .md file no larger than 2 MB.');
      setKnowledgeStatus('Choose a .txt or .md file no larger than 2 MB.', true);
      return;
    }
    try {
      setKnowledgeProgress(0, 'Reading selected file', 'The file text is being loaded into this draft; it is not saved yet.');
      const content = await file.text();
      if (content.trim().length > 30000) {
        knowledgeNoteFile.value = '';
        setKnowledgeProgress(0, 'File not loaded', 'Shorten the file to 30,000 characters or fewer, then select it again.');
        setKnowledgeStatus('This file is longer than 30,000 characters. Shorten it before saving.', true);
        return;
      }
      knowledgeNoteContent.value = content;
      knowledgeNoteFile.dataset.sourceName = file.name;
      if (!knowledgeNoteTitle.value.trim()) {
        knowledgeNoteTitle.value = file.name.replace(/\.(txt|md)$/i, '').replace(/[_-]+/g, ' ');
      }
      setKnowledgeProgress(1, 'Draft ready', 'Text is in this form only. Choose who can use it, then press Save note to store it.');
      setKnowledgeStatus('Text loaded into this draft only; it is not saved yet. Review it, choose who can use it, then click Save note.');
    } catch (error) {
      knowledgeNoteFile.value = '';
      setKnowledgeProgress(0, 'File could not be loaded', 'The note was not saved. Try another .txt or .md file.');
      setKnowledgeStatus(`Could not read file: ${error.message}`, true);
    }
  });
  knowledgeNoteContent.addEventListener('input', () => {
    if (knowledgeNoteContent.value.trim()) {
      setKnowledgeProgress(1, 'Draft ready', 'Text is in this form only. Choose who can use it, then press Save note to store it.');
    } else {
      setKnowledgeProgress(0, 'Waiting for a note', 'Load a .txt or .md file, or write a note. It is only stored after you press Save note.');
    }
  });
  knowledgeNoteForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!isOwner || !session) {
      setKnowledgeStatus('Owner sign-in is required to save notes.', true);
      return;
    }
    const title = knowledgeNoteTitle.value.trim();
    const content = knowledgeNoteContent.value.trim();
    if (!title || !content) {
      setKnowledgeStatus('Enter a title and note content before saving.', true);
      return;
    }
    if (content.length > 30000) {
      setKnowledgeStatus('Note content must be 30,000 characters or fewer.', true);
      return;
    }

    const submit = knowledgeNoteForm.querySelector('button[type="submit"]');
    const isEditing = Boolean(knowledgeNoteId.value);
    const visibility = knowledgeNoteVisibility.value;
    const payload = {
      title,
      content,
      visibility,
      source_name: knowledgeNoteFile.files?.[0]?.name || knowledgeNoteFile.dataset.sourceName || null,
      updated_at: new Date().toISOString()
    };
    if (!isEditing) payload.created_by = session.user.id;
    submit.disabled = true;
    setKnowledgeProgress(2, 'Saving to Supabase', 'M100 cannot use this note until the save succeeds.');
    setKnowledgeStatus(isEditing ? 'Updating note…' : 'Saving note…');
    const result = isEditing
      ? await supabase.from('assistant_knowledge').update(payload).eq('id', knowledgeNoteId.value)
      : await supabase.from('assistant_knowledge').insert(payload);
    submit.disabled = false;
    if (result.error) {
      setKnowledgeProgress(1, 'Draft not saved', 'The text is still in the form. Fix the issue and save again.');
      setKnowledgeStatus(`Could not save note: ${result.error.message}`, true);
      return;
    }
    resetKnowledgeNoteForm();
    setKnowledgeProgress(3, 'Saved; confirming retrieval', 'The note is stored. Checking that the knowledge library is up to date.');
    if (!await loadOwnerKnowledge()) {
      setKnowledgeProgress(3, 'Saved; refresh needs attention', 'The note was saved, but the library could not be refreshed. Use Refresh knowledge to confirm it is searchable.');
      return;
    }
    setKnowledgeStatus(visibility === 'public'
      ? `Saved “${title}” as Public. If it is active, M100 can retrieve it for visitor answers. This is search, not model training.`
      : `Saved “${title}” as Internal. It is private and will not be used in visitor answers.`);
  });
  ownerAssistantForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const question = ownerAssistantQuestion.value.trim();
    if (!isOwner || !question) return;
    appendOwnerAssistantMessage(question, 'from-customer');
    ownerAssistantQuestion.value = '';
    const submit = ownerAssistantForm.querySelector('button[type="submit"]');
    submit.disabled = true;

    const faqAnswer = getAssistantReply(question);
    if (faqAnswer) {
      appendOwnerAssistantMessage(faqAnswer, 'from-staff');
      submit.disabled = false;
      return;
    }
    const query = getKnowledgeSearchQuery(question);
    if (!query) {
      appendOwnerAssistantMessage('I could not find a searchable topic in that message. Try a specific company or project question.', 'from-staff');
      submit.disabled = false;
      return;
    }
    try {
      const { data, error } = await supabase.rpc('search_assistant_knowledge', {
        p_query: query,
        p_include_internal: true
      });
      if (error) {
        appendOwnerAssistantMessage(`I could not search the notes: ${error.message}`, 'from-staff');
      } else {
        appendOwnerAssistantMessage(
          buildKnowledgeAnswer(question, data || [])
            || 'I do not have a verified answer in the FAQ or saved notes yet. Add a note or check the visitor question queue for related topics.',
          'from-staff'
        );
      }
    } catch (error) {
      appendOwnerAssistantMessage(`I could not search the notes: ${error.message}`, 'from-staff');
    } finally {
      submit.disabled = false;
      ownerAssistantQuestion.focus();
    }
  });
  runAssistantEvaluation.addEventListener('click', async () => {
    if (!session?.access_token) {
      setAssistantEvaluationStatus('Sign in with a staff account to run the assessment.', true);
      return;
    }

    runAssistantEvaluation.disabled = true;
    assistantEvaluationResults.replaceChildren();
    setAssistantEvaluationStatus('Checking the built-in FAQ answers…');
    try {
      const answers = ASSISTANT_BENCHMARK.map(({ question }) => getAssistantReply(question) || '');
      const report = createEvaluationReport(answers);
      renderAssistantEvaluation(report);
      setAssistantEvaluationStatus('FAQ check complete. Review any failed questions below.');
    } catch (error) {
      setAssistantEvaluationStatus(error.message || 'Could not complete the assessment. Try again shortly.', true);
    } finally {
      runAssistantEvaluation.disabled = false;
    }
  });

  document.getElementById('admin-chat-followup').addEventListener('submit', (event) => { event.preventDefault(); saveFollowup(); });
  document.getElementById('chat-toggle-followed').addEventListener('click', () => saveFollowup(activeChat.followup?.status === 'followed_up' ? 'open' : 'followed_up'));
  document.getElementById('refresh-chats').addEventListener('click', () => loadChats(activeChat?.id));

  document.getElementById('refresh-bookings').addEventListener('click', loadBookings);
  document.getElementById('estimate-valid').min = new Date().toISOString().slice(0, 10);
  document.getElementById('verified-payment-date').value = new Date().toISOString().slice(0, 10);

  if (!supabaseConfigured) {
    accessNotice.hidden = true;
    setupNotice.hidden = false;
    return;
  }
  supabase.auth.onAuthStateChange((_event, currentSession) => {
    window.setTimeout(() => {
      renderSession(currentSession).catch(showAuthFailure);
    }, 0);
  });
  supabase.auth.getSession()
    .then(({ data, error }) => {
      if (error) throw error;
      return renderSession(data.session);
    })
    .catch(showAuthFailure);
});