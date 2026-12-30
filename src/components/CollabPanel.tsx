import React, { useState } from 'react';
import { Check, Copy, MapPin, Send, Trash2, Users, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionStatus, LocalIdentity } from '../hooks/useCollaboration';
import type { RoomAnnotation, RoomMessage, RoomParticipant } from '../types';

interface CollabPanelProps {
  roomId: string;
  collabEnabled: boolean;
  status: ConnectionStatus;
  identity: LocalIdentity;
  participants: RoomParticipant[];
  annotations: RoomAnnotation[];
  messages: RoomMessage[];
  selectedAtomId: string | null;
  onToggleCollab: (enabled: boolean) => void;
  onJoinRoom: (roomCode: string) => void;
  onUpdateName: (name: string) => void;
  onAddAnnotation: (text: string) => void;
  onDeleteAnnotation: (id: string) => void;
  onSendMessage: (text: string) => void;
  onCopyInvite: () => void;
  copied: boolean;
}

export const CollabPanel: React.FC<CollabPanelProps> = ({
  roomId,
  collabEnabled,
  status,
  identity,
  participants,
  annotations,
  messages,
  selectedAtomId,
  onToggleCollab,
  onJoinRoom,
  onUpdateName,
  onAddAnnotation,
  onDeleteAnnotation,
  onSendMessage,
  onCopyInvite,
  copied,
}) => {
  const [roomInput, setRoomInput] = useState(roomId);
  const [nameInput, setNameInput] = useState(identity.name);
  const [noteInput, setNoteInput] = useState('');
  const [chatInput, setChatInput] = useState('');

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    if (cleaned) {
      onJoinRoom(cleaned);
    }
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    onAddAnnotation(noteInput.trim());
    setNoteInput('');
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendMessage(chatInput.trim());
    setChatInput('');
  };

  const statusText =
    status === 'connected'
      ? `Synced · ${participants.length} online`
      : status === 'connecting'
      ? 'Connecting to room...'
      : status === 'offline'
      ? 'Offline — Local mode'
      : 'Local Solo Mode';

  return (
    <div className="space-y-4">
      {/* Connection bar */}
      <div className="rounded-md bg-[#0B111E] border border-slate-800 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {status === 'connected' ? (
              <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <WifiOff className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <span className="text-xs font-medium text-slate-200 truncate">{statusText}</span>
          </div>
          <button
            type="button"
            onClick={() => onToggleCollab(!collabEnabled)}
            className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
              collabEnabled
                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
            }`}
          >
            {collabEnabled ? 'Leave' : 'Connect'}
          </button>
        </div>

        <form onSubmit={handleJoinSubmit} className="flex gap-1.5">
          <input
            type="text"
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
            placeholder="ROOM-CODE"
            aria-label="Room code"
            className="flex-1 min-w-0 rounded-md bg-[#101725] border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            className="rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap cursor-pointer"
          >
            Join
          </button>
        </form>

        <button
          type="button"
          onClick={onCopyInvite}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-[#101725] hover:bg-slate-800 px-3 py-1.5 text-xs text-slate-200 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Invite Link Copied' : `Copy Room Link (${roomId})`}
        </button>
      </div>

      {/* Display name */}
      <div className="space-y-1">
        <label htmlFor="researcher-name" className="text-xs text-slate-400">
          Your Name
        </label>
        <div className="flex gap-1.5">
          <input
            id="researcher-name"
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onBlur={() => onUpdateName(nameInput)}
            className="flex-1 min-w-0 rounded-md bg-[#0B111E] border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
          />
          <button
            type="button"
            onClick={() => onUpdateName(nameInput)}
            className="rounded-md bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
          >
            Set
          </button>
        </div>
      </div>

      {/* Active researchers list */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
          <Users className="w-3.5 h-3.5 text-slate-400" />
          <span>Active Researchers ({participants.length || 1})</span>
        </div>
        <div className="divide-y divide-slate-800/70 rounded-md border border-slate-800 bg-[#0B111E]">
          {participants.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-400 flex items-center justify-between">
              <span className="truncate">{identity.name} (you, local)</span>
              <span className="text-[11px] font-mono text-slate-500">Solo</span>
            </div>
          ) : (
            participants.map((p) => (
              <div key={p.id} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-slate-200 truncate">
                    {p.name}
                    {p.id === identity.id ? ' (you)' : ''}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0 capitalize">
                  {p.role}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Pinned Atom Annotations */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
          <MapPin className="w-3.5 h-3.5 text-slate-400" />
          <span>Pinned Notes {selectedAtomId ? `(on ${selectedAtomId})` : '(general)'}</span>
        </div>
        <form onSubmit={handleNoteSubmit} className="flex gap-1.5">
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder={selectedAtomId ? `Note about ${selectedAtomId}...` : 'Add structure note...'}
            className="flex-1 min-w-0 rounded-md bg-[#0B111E] border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            className="rounded-md bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
          >
            Pin
          </button>
        </form>
        {annotations.length > 0 && (
          <div className="space-y-1.5 max-h-36 overflow-y-auto lab-scroll">
            {annotations.map((ann) => (
              <div key={ann.id} className="rounded bg-[#0B111E] border border-slate-800 px-2.5 py-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="truncate font-medium" style={{ color: ann.authorColor }}>
                    {ann.authorName}{ann.atomId ? ` · ${ann.atomId}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteAnnotation(ann.id)}
                    aria-label="Remove note"
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                <p className="text-slate-200 mt-0.5 leading-snug">{ann.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Room Chat */}
      <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
        <span className="text-xs font-medium text-slate-300">Room Discussion</span>
        <div className="rounded-md border border-slate-800 bg-[#0B111E] p-2.5 space-y-2 max-h-44 overflow-y-auto lab-scroll">
          {messages.length === 0 ? (
            <p className="text-xs text-slate-500">
              No messages yet. Share the room link to collaborate with another researcher in real time.
            </p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="text-xs space-y-0.5">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span className="font-medium" style={{ color: m.authorColor }}>
                    {m.authorName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono capitalize">{m.role}</span>
                </div>
                <p className="text-slate-200 leading-snug">{m.text}</p>
              </div>
            ))
          )}
        </div>
        <form onSubmit={handleChatSubmit} className="flex gap-1.5">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Message room..."
            aria-label="Send message to room"
            className="flex-1 min-w-0 rounded-md bg-[#0B111E] border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            aria-label="Send message"
            className="inline-flex items-center justify-center rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 px-2.5 py-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
