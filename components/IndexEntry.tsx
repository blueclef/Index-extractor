
import React, { useState } from 'react';
import { IndexEntry as IndexEntryType } from '../types';
import { EditIcon, TrashIcon, CheckIcon, XIcon, PlusIcon } from './Icons';

interface IndexEntryProps {
  entry: IndexEntryType;
  level: number;
  onUpdate: (entry: IndexEntryType) => void;
  onDelete: (entryId: string) => void;
}

export const IndexEntry: React.FC<IndexEntryProps> = ({ entry, level, onUpdate, onDelete }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedTerm, setEditedTerm] = useState(entry.term);
  const [editedLocators, setEditedLocators] = useState(entry.locators.join(', '));

  const handleSave = () => {
    onUpdate({
        ...entry,
        term: editedTerm,
        locators: editedLocators.split(',').map(s => s.trim()).filter(Boolean),
    });
    setIsEditing(false);
  };
  
  const handleCancel = () => {
    setEditedTerm(entry.term);
    setEditedLocators(entry.locators.join(', '));
    setIsEditing(false);
  };

  const handleAddSubEntry = () => {
    const newSubEntry: IndexEntryType = {
        id: crypto.randomUUID(),
        term: 'New Sub-entry',
        locators: [],
        significance: false,
        crossReferences: [],
        subEntries: []
    };
    onUpdate({
        ...entry,
        subEntries: [...entry.subEntries, newSubEntry]
    });
  };

  const handleSubEntryUpdate = (updatedSubEntry: IndexEntryType) => {
    onUpdate({
        ...entry,
        subEntries: entry.subEntries.map(sub => sub.id === updatedSubEntry.id ? updatedSubEntry : sub)
    });
  };

  const handleSubEntryDelete = (subEntryId: string) => {
    onUpdate({
        ...entry,
        subEntries: entry.subEntries.filter(sub => sub.id !== subEntryId)
    });
  };

  return (
    <div style={{ marginLeft: `${level * 1.5}rem` }} className="group relative py-1">
        <div className="flex items-center justify-between">
            {isEditing ? (
                <div className="flex-grow flex items-center gap-2">
                    <input 
                        type="text" 
                        value={editedTerm}
                        onChange={(e) => setEditedTerm(e.target.value)}
                        className="flex-1 px-1 py-0.5 text-sm border border-indigo-300 rounded-sm focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                    />
                    <input 
                        type="text" 
                        value={editedLocators}
                        onChange={(e) => setEditedLocators(e.target.value)}
                        className="w-48 px-1 py-0.5 text-sm border border-indigo-300 rounded-sm focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                        placeholder="e.g. 24, 105-107"
                    />
                </div>
            ) : (
                <div className="flex-grow">
                    <span>{entry.term}</span>
                    {entry.locators.length > 0 && ", "}
                    {entry.locators.map((locator, index) => (
                        <span key={index} className={entry.significance ? 'font-bold' : ''}>
                        {locator}{index < entry.locators.length - 1 && ', '}
                        </span>
                    ))}
                    {entry.crossReferences.map((cr, i) => (
                        <em key={i} className="ml-2 text-slate-600">
                        {cr.type} {cr.target}
                        </em>
                    ))}
                </div>
            )}
            
            <div className={`absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-1 bg-white bg-opacity-80 backdrop-blur-sm p-1 rounded-md shadow-sm opacity-0 group-hover:opacity-100 transition-opacity ${isEditing ? 'opacity-100' : ''}`}>
                {isEditing ? (
                    <>
                        <button onClick={handleSave} className="p-1 text-green-600 hover:bg-green-100 rounded"><CheckIcon className="w-4 h-4"/></button>
                        <button onClick={handleCancel} className="p-1 text-red-600 hover:bg-red-100 rounded"><XIcon className="w-4 h-4"/></button>
                    </>
                ) : (
                    <>
                        <button onClick={handleAddSubEntry} className="p-1 text-blue-600 hover:bg-blue-100 rounded"><PlusIcon className="w-4 h-4"/></button>
                        <button onClick={() => setIsEditing(true)} className="p-1 text-slate-600 hover:bg-slate-100 rounded"><EditIcon className="w-4 h-4"/></button>
                        <button onClick={() => onDelete(entry.id)} className="p-1 text-slate-600 hover:bg-slate-100 rounded"><TrashIcon className="w-4 h-4"/></button>
                    </>
                )}
            </div>
        </div>

        {entry.subEntries && entry.subEntries.length > 0 && (
            <div>
            {entry.subEntries.map(subEntry => (
                <IndexEntry 
                    key={subEntry.id} 
                    entry={subEntry} 
                    level={level + 1}
                    onUpdate={handleSubEntryUpdate}
                    onDelete={handleSubEntryDelete}
                />
            ))}
            </div>
        )}
    </div>
  );
};
