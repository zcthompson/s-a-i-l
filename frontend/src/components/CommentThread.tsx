import { Banner, ConfirmDialog, Skeleton, toast, usePageTitle } from './kit';
import { EmptyState } from './workspacePrimitives';
import { ActionButton } from './ActionButton';
import { useState, useEffect, useRef } from 'react';
import { api, getAuthUsername, getAuthIsAdmin } from '../lib/api';
import { Comment } from '../types/use_case';
import { MessageCircle, Pencil, Trash2 } from 'lucide-react';

interface CommentThreadProps {
  useCaseId: number;
  useCaseTitle?: string;
  onBack?: () => void;
  /** UX-51: the Back control names its real target — the workspace handoff
   *  keeps the detail label; a thread opened from the inbox says inbox. */
  backLabel?: string;
  backAriaLabel?: string;
}

const editBtnStyle = {
  padding: '4px 10px',
  background: 'var(--brand-50)',
  color: 'var(--brand-700)',
  border: '1px solid var(--brand-500)',
  borderRadius: 'var(--radius-sm)',
  cursor: 'pointer',
  fontSize: '0.75rem',
};

const deleteBtnStyle = {
  padding: '4px 10px',
  background: 'var(--status-negative-soft)',
  color: 'var(--status-negative)',
  border: '1px solid var(--status-negative)',
  borderRadius: 'var(--radius-sm)',
  cursor: 'pointer',
  fontSize: '0.75rem',
};

export function CommentThread({ useCaseId, useCaseTitle, onBack, backLabel = '← Back to Detail', backAriaLabel = 'Back to use case detail' }: CommentThreadProps) {
  usePageTitle('Comments · S-A-I-L');
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [commentToDelete, setCommentToDelete] = useState<Comment | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const username = getAuthUsername();
  const isAdmin = getAuthIsAdmin();

  // Author or admin may edit/delete (backend enforces the same rule; this
  // only controls the UI affordances).
  const canModify = (comment: Comment) =>
    isAdmin || (username !== '' && comment.user_name === username);

  const fetchComments = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getComments(useCaseId);
      setComments(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load comments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCommentToDelete(null);
    fetchComments();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- pre-existing dependency list; change only with UI verification
  }, [useCaseId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    try {
      await api.createComment(useCaseId, newComment);
      toast('Comment posted.', { tone: 'success' });
      setNewComment('');
      await fetchComments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post comment');
    }
  };

  const startEdit = (comment: Comment) => {
    setEditingId(comment.id);
    setEditContent(comment.content);
    setError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditContent('');
  };

  const handleSaveEdit = async (commentId: number) => {
    if (!editContent.trim() || busy) return;
    setBusy(true);
    try {
      await api.updateComment(commentId, editContent);
      toast('Comment saved.', { tone: 'success' });
      cancelEdit();
      await fetchComments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save comment');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (comment: Comment) => {
    setCommentToDelete(null);
    setBusy(true);
    try {
      await api.deleteComment(comment.id);
      toast('Comment deleted.', { tone: 'success' });
      if (editingId === comment.id) cancelEdit();
      await fetchComments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete comment');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: '2rem', padding: '1.5rem', background: 'var(--neutral-0)', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow-sm)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, color: 'var(--neutral-700)' }}>
          <MessageCircle size="1em" aria-hidden style={{ verticalAlign: 'text-bottom' }} /> Comments &amp; Collaboration{useCaseTitle ? <> — {useCaseTitle}</> : null}
        </h3>
        {onBack && (
          <button aria-label={backAriaLabel}
            onClick={onBack}
            style={{
              padding: '8px 16px',
              background: 'var(--neutral-500)',
              color: 'var(--neutral-0)',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
              fontWeight: 'bold'
            }}
          >
            {backLabel}
          </button>
        )}
      </div>
      <div style={{ marginBottom: '1rem', fontSize: '0.8rem', color: 'var(--neutral-500)' }}>
        {username
          ? <>Posting as <strong style={{ color: 'var(--brand-700)' }}>{username}</strong> — use @username to mention a teammate</>
          : 'Not signed in'}
      </div>
      <form onSubmit={handleSubmit} style={{ marginBottom: '1.5rem' }}>
        <textarea ref={composer} aria-label="Type a comment... Use @username for mentions"
          placeholder="Type a comment... Use @username for mentions"
          value={newComment}
          onChange={e => setNewComment(e.target.value)}
          rows={3}
          style={{ width: '100%', padding: '12px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', resize: 'vertical', fontFamily: 'inherit', background: 'var(--neutral-0)', color: 'var(--ink)' }}
        />
        <button aria-label="Post comment"
          type="submit"
          disabled={!newComment.trim()}
          style={{ marginTop: '0.5rem', padding: '8px 16px', background: (!newComment.trim()) ? 'var(--neutral-400)' : 'var(--brand-500)', color: 'var(--neutral-0)', border: 'none', borderRadius: 'var(--radius-sm)', cursor: (!newComment.trim()) ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
        >
          Post Comment
        </button>
      </form>
      {error && (
        <Banner tone="error">{error} <ActionButton variant="quiet" density="compact" aria-label="Retry loading comments" onClick={() => void fetchComments()}>Retry</ActionButton></Banner>
      )}
      {commentToDelete && (
        <ConfirmDialog open title="Delete comment?" consequence="This comment will be permanently deleted."
          confirmLabel="Delete comment" confirmVariant="danger" onCancel={() => setCommentToDelete(null)} onConfirm={() => void handleDelete(commentToDelete)} />
      )}
      {loading ? (
        <div role="status" aria-label="Loading comments"><Skeleton height="var(--space-6)" /></div>
      ) : comments.length === 0 ? (
        error ? null : <EmptyState compact title="No comments yet." explanation="Start the conversation." actionLabel="Write a comment" onAction={() => composer.current?.focus()} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {comments.map((comment) => (
            <div key={comment.id} style={{ padding: '1rem', background: 'var(--neutral-0)', borderRadius: 'var(--radius)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <strong style={{ color: 'var(--brand-700)' }}>{comment.user_name}</strong>
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {canModify(comment) && (
                    <>
                      <button aria-label={`Edit comment by ${comment.user_name}`}
                        onClick={() => startEdit(comment)}
                        style={editBtnStyle}
                      >
                        <Pencil size="1em" aria-hidden style={{ verticalAlign: 'text-bottom' }} /> Edit
                      </button>
                      <button aria-label={`Delete comment by ${comment.user_name}`}
                        disabled={busy} onClick={() => setCommentToDelete(comment)}
                        style={deleteBtnStyle}
                      >
                        <Trash2 size="1em" aria-hidden style={{ verticalAlign: 'text-bottom' }} /> Delete
                      </button>
                    </>
                  )}
                  <span style={{ fontSize: '0.8rem', color: 'var(--neutral-500)' }}>{new Date(comment.created_at).toLocaleString()}</span>
                </span>
              </div>
              {editingId === comment.id ? (
                <div>
                  <textarea
                    aria-label="Edit comment"
                    value={editContent}
                    onChange={e => setEditContent(e.target.value)}
                    rows={3}
                    style={{ width: '100%', padding: '12px', border: '1px solid var(--neutral-400)', borderRadius: 'var(--radius)', resize: 'vertical', fontFamily: 'inherit', background: 'var(--neutral-0)', color: 'var(--ink)', marginBottom: '0.5rem' }}
                  />
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button aria-label="Save comment edit"
                      onClick={() => handleSaveEdit(comment.id)}
                      disabled={busy || !editContent.trim()}
                      style={{ padding: '6px 14px', background: (busy || !editContent.trim()) ? 'var(--neutral-400)' : 'var(--brand-500)', color: 'var(--neutral-0)', border: 'none', borderRadius: 'var(--radius-sm)', cursor: (busy || !editContent.trim()) ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
                    >
                      Save
                    </button>
                    <button aria-label="Cancel comment edit"
                      onClick={cancelEdit}
                      style={{ padding: '6px 14px', background: 'var(--divider)', color: 'var(--neutral-700)', border: 'none', borderRadius: 'var(--radius-sm)', cursor: 'pointer' }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ lineHeight: '1.5' }}>
                  {comment.content.split(/(@\w+)/).map((part: string, i: number) =>
                    part.startsWith('@') ? (
                      <span key={i} style={{ background: 'var(--brand-50)', padding: '2px 4px', borderRadius: 'var(--radius-sm)', fontWeight: 'bold' }}>{part}</span>
                    ) : (
                      part
                    )
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export default CommentThread;
