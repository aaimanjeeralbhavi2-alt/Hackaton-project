import { useState } from 'react';
import { Pencil, Plus, ShieldAlert, Trash2, UserCheck, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';

export default function ContactsView({ contacts = [], token, simulateOffline, onUpdated }) {
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [relation, setRelation] = useState('');
  const [tier, setTier] = useState('PRIMARY');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setEmail('');
    setRelation('');
    setTier('PRIMARY');
    setFormError('');
  };

  const startEdit = (c) => {
    setEditingId(c.id);
    setName(c.name);
    setPhone(c.phone || '');
    setEmail(c.email || '');
    setRelation(c.relation || '');
    setTier(c.tier);
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const digits = phone.replace(/\D/g, '');
    if (name.trim().length < 2) {
      setFormError('Name must be at least 2 characters.');
      return;
    }
    if (!email.trim() && (digits.length < 7 || digits.length > 15)) {
      setFormError('Enter a valid phone number (7–15 digits) or registered email.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        relation: relation.trim(),
        tier,
      };
      if (editingId) {
        await apiRequest(`/api/contacts/${editingId}`, {
          method: 'PATCH',
          token,
          simulateOffline,
          body: payload,
        });
      } else {
        await apiRequest('/api/contacts', {
          method: 'POST',
          token,
          simulateOffline,
          body: payload,
        });
      }
      resetForm();
      onUpdated();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiRequest(`/api/contacts/${id}`, {
        method: 'DELETE',
        token,
        simulateOffline,
      });
      if (editingId === id) resetForm();
      onUpdated();
    } catch (err) {
      setFormError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-400" />
            <h2 className="text-lg font-semibold">Trusted Contacts</h2>
          </div>
          <span className="text-xs text-slate-400">{contacts.length} configured</span>
        </div>

        <p className="text-xs text-slate-400 mb-4">
          <strong className="text-slate-200">PRIMARY</strong> contacts are notified immediately on SOS.{' '}
          <strong className="text-slate-200">SECONDARY</strong> contacts are notified automatically if no primary responder acknowledges in time.
        </p>

        {contacts.length === 0 ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">No trusted contacts assigned</div>
              <p className="text-xs text-amber-200/80 mt-0.5">
                You can still trigger an SOS, but nobody is assigned to receive it yet. Add at least one Primary contact below.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {contacts.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/80 border border-slate-700/60"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-slate-100">{c.name}</span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                        c.tier === 'PRIMARY'
                          ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                          : 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                      }`}
                    >
                      {c.tier}
                    </span>
                    {c.responderId && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                        <UserCheck className="w-3.5 h-3.5" /> App Responder
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {c.phone} • {c.relation || 'Trusted Contact'}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(c)}
                    aria-label={`Edit ${c.name}`}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    aria-label={`Delete ${c.name}`}
                    className="px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 text-xs flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Form */}
      <form onSubmit={handleSubmit} className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
        <h3 className="text-base font-semibold flex items-center gap-2">
          <Plus className="w-4 h-4 text-blue-400" />
          {editingId ? 'Edit Trusted Contact' : 'Add Trusted Contact'}
        </h3>

        {formError && (
          <div role="alert" className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Full Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Meera Nair"
              className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Phone Number</span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 90000 20001"
              className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Registered Email (for Real Accounts)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="responder@example.com"
              className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </label>
          <label className="block text-xs text-slate-300 space-y-1">
            <span>Relationship</span>
            <input
              type="text"
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
              placeholder="Sister, Friend, Colleague"
              className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </label>
          <div className="block text-xs text-slate-300 space-y-1">
            <span>Escalation Tier</span>
            <div className="grid grid-cols-2 gap-2">
              {['PRIMARY', 'SECONDARY'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTier(t)}
                  className={`min-h-[48px] rounded-xl text-xs font-semibold border transition ${
                    tier === t
                      ? 'bg-blue-600 text-white border-blue-400'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Contact'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-3 rounded-xl bg-slate-800 text-slate-300 text-sm"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
