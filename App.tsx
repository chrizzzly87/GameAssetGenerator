import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import type { BackgroundOption, FileWithReference, ExtensionDirection } from './types';
import { generateCharacterPose, generateGameAsset, describeImageStyle, describeCharacterStyle, generateBackground, extendImage, analyzeAndSeparateLayers } from './services/geminiService';

declare var JSZip: any;

type ActiveTab = 'character' | 'assets' | 'background';
type DescriptionFormat = 'keywords' | 'json';
type BackgroundGenerationMode = 'complete' | 'extend' | 'separator';


// A custom hook to persist state to localStorage
function usePersistentState<T>(key: string, defaultValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
    const [state, setState] = useState(() => {
        try {
            const storedValue = window.localStorage.getItem(key);
            return storedValue ? JSON.parse(storedValue) : defaultValue;
        } catch (error) {
            console.error(`Error reading localStorage key "${key}":`, error);
            return defaultValue;
        }
    });

    useEffect(() => {
        try {
            window.localStorage.setItem(key, JSON.stringify(state));
        } catch (error) {
            console.error(`Error setting localStorage key "${key}":`, error);
        }
    }, [key, state]);

    return [state, setState];
}


// --- ICONS (as stateless components) ---
const UserGroupIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-4.663M12 12a3 3 0 100-6 3 3 0 000 6z" />
    </svg>
);

const Squares2x2Icon: React.FC<{ className?: string }> = ({ className }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" >
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
    </svg>
);

const PhotoIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
    </svg>
);


const UploadIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
  </svg>
);

const SparklesIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m1-12a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1h-6a1 1 0 01-1-1V6z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 3.13a4 4 0 010 7.75L12 15l-4-4.12a4 4 0 010-7.75" />
  </svg>
);

const TrashIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
  </svg>
);

const PlusIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
  </svg>
);

const DownloadIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
  </svg>
);

const ClearIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);

const CheckCircleIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);


const LoadingSpinner: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
    <svg className={`animate-spin ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);


// --- PRESET DATA ---
const characterPresets: Record<string, string[]> = {
    'T-Pose Turnaround': [
        'Front view T-pose, perfectly symmetrical, centered in frame',
        'Right side view T-pose, centered in frame',
        'Back view T-pose, perfectly symmetrical, centered in frame',
        'Left side view T-pose, centered in frame',
    ],
    'Platformer Actions': [
        'Idle animation frame, standing still, relaxed pose',
        'Walking animation frame, mid-stride, right foot forward',
        'Running animation frame, energetic, arms pumping',
        'Jumping animation frame, at the peak of the arc, legs tucked',
        'Falling animation frame, slight look of surprise',
        'Crouching animation frame, low profile',
        'Attacking animation frame, swinging a sword',
    ],
    'Facial Expressions': ['Happy, joyful', 'Sad, crying a single tear', 'Angry, shouting', 'Surprised, gasping', 'Neutral, calm'],
};

const assetPresets: Record<string, string> = {
    'UI & HUD Elements': 'Health bar (full)\nMana bar (full)\nStamina bar (full)\nGold coin icon\nSilver coin icon\nHeart icon\nSimple square button frame',
    'Fantasy Collectibles': 'Small red health potion\nLarge blue mana potion\nGold key\nSilver key\nSparkling diamond gem\nGlowing ruby gem\nAncient scroll, tied with a ribbon',
    'Platformer Tileset (Grass & Dirt)': 'Seamless grassy top tile, flat\nSeamless dirt tile to go below grass\nSeamless deep dirt tile\nGrassy left edge tile\nGrassy right edge tile\nFloating single grass platform with rounded edges',
    'Fantasy Weapons': 'Simple iron sword\nOrnate elven bow\nWooden round shield with iron boss\nWizard staff with a glowing crystal\nDwarven battle axe',
};


// --- UI COMPONENTS ---

const Header: React.FC = () => (
  <header className="text-center">
    <h1 className="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-500">
      Game Asset Generator
    </h1>
    <p className="mt-2 text-lg text-gray-300">Create characters, props, and tiles with a consistent art style.</p>
  </header>
);

interface TabSelectorProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

const TabSelector: React.FC<TabSelectorProps> = ({ activeTab, onTabChange }) => (
    <div className="flex justify-center p-1 bg-gray-700 rounded-lg">
        <button
            onClick={() => onTabChange('character')}
            className={`w-1/3 flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition ${activeTab === 'character' ? 'bg-purple-600 text-white' : 'text-gray-300 hover:bg-gray-600'}`}
        >
            <UserGroupIcon className="w-5 h-5" />
            Character Poses
        </button>
        <button
            onClick={() => onTabChange('assets')}
            className={`w-1/3 flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition ${activeTab === 'assets' ? 'bg-purple-600 text-white' : 'text-gray-300 hover:bg-gray-600'}`}
        >
            <Squares2x2Icon className="w-5 h-5" />
            Tiles & Assets
        </button>
        <button
            onClick={() => onTabChange('background')}
            className={`w-1/3 flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition ${activeTab === 'background' ? 'bg-purple-600 text-white' : 'text-gray-300 hover:bg-gray-600'}`}
        >
            <PhotoIcon className="w-5 h-5" />
            Backgrounds
        </button>
    </div>
);


interface ImageUploaderProps {
  files: FileWithReference[];
  onFilesChange: (files: FileWithReference[]) => void;
  title: string;
  description: string;
  isMultiple?: boolean;
}

const ImageUploader: React.FC<ImageUploaderProps> = ({ files, onFilesChange, title, description, isMultiple = true }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const objectUrls = useMemo(() => files.map(f => URL.createObjectURL(f.file)), [files]);

  useEffect(() => {
    return () => {
      objectUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [objectUrls]);

  const handleFilesAdd = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const newRawFiles = Array.from(event.target.files);
      const newFilesWithRef: FileWithReference[] = newRawFiles.map(file => ({
        id: crypto.randomUUID(),
        file,
        description: '',
      }));
      
      const combined = isMultiple ? [...files, ...newFilesWithRef] : newFilesWithRef.slice(0, 1);

      if (files.length === 0 && combined.length > 0) {
        combined[0].description = 'Main reference';
      }
      
      onFilesChange(combined);
      
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleRemoveFile = (index: number) => {
    const newFiles = files.filter((_, i) => i !== index);
    onFilesChange(newFiles);
  };

  const handleDescriptionChange = (index: number, description: string) => {
    const newFiles = [...files];
    newFiles[index].description = description;
    onFilesChange(newFiles);
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-300 mb-2">{title}</label>
      <div
        className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-600 border-dashed rounded-md cursor-pointer hover:border-purple-500 transition-colors"
        onClick={() => inputRef.current?.click()}
      >
        <div className="space-y-1 text-center">
          <UploadIcon className="mx-auto h-12 w-12 text-gray-500" />
          <p className="text-sm text-gray-400">
            <span className="font-semibold text-purple-400">Click to upload</span> or drag and drop
          </p>
          <p className="text-xs text-gray-500">{description}</p>
        </div>
        <input ref={inputRef} type="file" multiple={isMultiple} accept="image/*" className="hidden" onChange={handleFilesAdd} />
      </div>
      {files.length > 0 && (
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {files.map((fileWithRef, index) => (
            <div key={fileWithRef.id}>
              <div className="relative group">
                <div className={`aspect-square rounded-lg overflow-hidden border-2 ${index === 0 ? 'border-purple-500' : 'border-gray-700'}`}>
                  <img src={objectUrls[index]} alt={`Preview ${index + 1}`} className="w-full h-full object-cover" />
                </div>
                <button
                  onClick={() => handleRemoveFile(index)}
                  className="absolute top-1 right-1 bg-gray-900 bg-opacity-70 rounded-full p-1 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                  aria-label={`Remove image ${index + 1}`}
                >
                  <TrashIcon className="w-4 h-4" />
                </button>
                {index === 0 && <div className="absolute top-1 left-1 bg-purple-600 text-white text-xs font-bold px-2 py-1 rounded">Reference</div>}
              </div>
              <input
                type="text"
                value={fileWithRef.description}
                onChange={(e) => handleDescriptionChange(index, e.target.value)}
                placeholder="Describe this image's purpose..."
                className="mt-2 w-full text-xs bg-gray-700 border border-gray-600 rounded p-1.5 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                aria-label={`Reference description for image ${index + 1}`}
               />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};


interface GlobalRulesInputProps {
  rules: string;
  onRulesChange: (rules: string) => void;
  title: string;
  placeholder: string;
  extraAction?: React.ReactNode;
  rows?: number;
}

const GlobalRulesInput: React.FC<GlobalRulesInputProps> = ({ rules, onRulesChange, title, placeholder, extraAction, rows = 4 }) => (
  <div>
    <div className="flex justify-between items-center mb-2 flex-wrap gap-2">
      <label htmlFor="global-rules" className="block text-sm font-medium text-gray-300">
        {title}
      </label>
      {extraAction}
    </div>
    <textarea
      id="global-rules"
      rows={rows}
      value={rules}
      onChange={(e) => onRulesChange(e.target.value)}
      placeholder={placeholder}
      className="w-full bg-gray-700 border border-gray-600 rounded-md shadow-sm py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition"
    />
  </div>
);


interface PresetSelectorProps {
    presets: Record<string, any>;
    onSelect: (value: any) => void;
    label: string;
}

const PresetSelector: React.FC<PresetSelectorProps> = ({ presets, onSelect, label }) => (
    <div>
        <label htmlFor="preset-selector" className="block text-sm font-medium text-gray-300 mb-2">
            {label}
        </label>
        <select
            id="preset-selector"
            onChange={(e) => {
                if (e.target.value) {
                    onSelect(presets[e.target.value]);
                    e.target.value = ''; // Reset dropdown after selection
                }
            }}
            className="w-full bg-gray-700 border border-gray-600 rounded-md shadow-sm py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition"
        >
            <option value="">Select a preset...</option>
            {Object.keys(presets).map(name => (
                <option key={name} value={name}>{name}</option>
            ))}
        </select>
    </div>
);


interface PoseInputListProps {
  poses: string[];
  onPosesChange: (poses: string[]) => void;
  isLoading: boolean;
  currentlyGeneratingIndex: number | null;
}

const PoseInputList: React.FC<PoseInputListProps> = ({ poses, onPosesChange, isLoading, currentlyGeneratingIndex }) => {
  const handlePoseChange = (index: number, value: string) => {
    const newPoses = [...poses];
    newPoses[index] = value;
    onPosesChange(newPoses);
  };

  const addPoseInput = () => {
    onPosesChange([...poses, '']);
  };

  const removePoseInput = (index: number) => {
    const newPoses = [...poses];
    newPoses.splice(index, 1);
    onPosesChange(newPoses);
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-300 mb-2">3. Name Poses or Expressions</label>
      <div className="space-y-3">
        {poses.map((pose, index) => (
          <div key={index} className="flex items-center space-x-2">
            <input
              type="text"
              value={pose}
              onChange={(e) => handlePoseChange(index, e.target.value)}
              placeholder="e.g., happy, jumping, casting a spell"
              className="flex-grow bg-gray-700 border border-gray-600 rounded-md shadow-sm py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition"
              disabled={isLoading}
            />
            {isLoading && currentlyGeneratingIndex === index && (
                <div className="flex items-center text-sm text-purple-400 whitespace-nowrap">
                    <LoadingSpinner className="w-4 h-4 mr-2" />
                    <span>Generating...</span>
                </div>
            )}
            {poses.length > 1 && !isLoading && (
              <button 
                onClick={() => removePoseInput(index)} 
                className="p-2 text-gray-400 hover:text-red-400 transition rounded-full"
                aria-label="Remove pose"
              >
                <TrashIcon className="w-5 h-5" />
              </button>
            )}
          </div>
        ))}
      </div>
      <button
        onClick={addPoseInput}
        disabled={isLoading}
        className="mt-3 flex items-center text-sm font-semibold text-purple-400 hover:text-purple-300 transition disabled:text-gray-500 disabled:cursor-not-allowed"
      >
        <PlusIcon className="w-4 h-4 mr-1" />
        Add another pose
      </button>
    </div>
  );
};

interface AssetListInputProps {
    assetList: string;
    onAssetListChange: (list: string) => void;
}

const AssetListInput: React.FC<AssetListInputProps> = ({ assetList, onAssetListChange }) => (
    <div>
        <label htmlFor="asset-list" className="block text-sm font-medium text-gray-300 mb-2">
            3. List Assets to Create (one per line)
        </label>
        <textarea
            id="asset-list"
            rows={5}
            value={assetList}
            onChange={(e) => onAssetListChange(e.target.value)}
            placeholder={"e.g., small health potion\ngold coin\nwooden sword\nstone wall tile (seamless)"}
            className="w-full bg-gray-700 border border-gray-600 rounded-md shadow-sm py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition"
        />
    </div>
);

interface AssetGenerationStatusProps {
    assetList: string;
    currentlyGeneratingIndex: number | null;
    completedIndices: Set<number>;
    onItemClick: (index: number) => void;
}

const AssetGenerationStatus: React.FC<AssetGenerationStatusProps> = ({ assetList, currentlyGeneratingIndex, completedIndices, onItemClick }) => (
    <div>
        <label className="block text-sm font-medium text-gray-300 mb-2">3. Generating Assets...</label>
        <div className="bg-gray-700 border border-gray-600 rounded-md p-3 space-y-2">
            {assetList.split('\n').map((asset, index) => {
                const trimmedAsset = asset.trim();
                if (!trimmedAsset) return null;
                
                const isCompleted = completedIndices.has(index);
                const isGenerating = currentlyGeneratingIndex === index;

                let statusIndicator;
                if (isCompleted) {
                    statusIndicator = <CheckCircleIcon className="w-5 h-5 text-green-400" />;
                } else if (isGenerating) {
                    statusIndicator = (
                        <div className="flex items-center text-sm text-purple-400">
                            <LoadingSpinner className="w-4 h-4 mr-2" />
                            <span>Generating...</span>
                        </div>
                    );
                } else {
                     statusIndicator = <span className="text-xs text-gray-500">Pending</span>;
                }

                return (
                    <div 
                        key={index} 
                        className={`flex items-center justify-between text-sm transition ${isCompleted ? 'cursor-pointer hover:bg-gray-600' : ''} p-1 rounded-md`}
                        onClick={isCompleted ? () => onItemClick(index) : undefined}
                        title={isCompleted ? 'Scroll to result' : ''}
                    >
                        <span className={isCompleted ? 'text-white font-medium' : 'text-gray-400'}>{trimmedAsset}</span>
                        <div className="flex-shrink-0">{statusIndicator}</div>
                    </div>
                );
            })}
        </div>
    </div>
);


interface BackgroundSelectorProps {
  selected: BackgroundOption;
  onSelect: (option: BackgroundOption) => void;
}

const colors = [
    { name: 'Pink', hex: '#EC4899' },
    { name: 'White', hex: '#FFFFFF' },
    { name: 'Black', hex: '#000000' },
    { name: 'Gray', hex: '#6B7280' },
    { name: 'Green', hex: '#22C55E' },
];

const BackgroundSelector: React.FC<BackgroundSelectorProps> = ({ selected, onSelect }) => (
  <div>
    <label className="block text-sm font-medium text-gray-300 mb-2">Background for Separated Layers</label>
    <div className="grid grid-cols-2 gap-4">
      <div
        onClick={() => onSelect('transparent')}
        className={`cursor-pointer rounded-md p-4 border-2 text-center transition ${selected === 'transparent' ? 'border-purple-500 bg-purple-900 bg-opacity-30' : 'border-gray-600 hover:border-gray-500'}`}
      >
        <div className="w-16 h-10 mx-auto rounded bg-cover" style={{ backgroundImage: 'url("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAAXNSR0IArs4c6QAAACRJREFUOE9jZGBgEGHAD97/B4MhgBGkB6McgyEljMEx0pE/M9b/AABO5erfS44m8wAAAABJRU5ErkJggg==")'}}></div>
        <p className="mt-2 font-medium text-sm">Transparent</p>
      </div>
      <div
        className={`rounded-md p-4 border-2 text-center transition ${selected !== 'transparent' ? 'border-purple-500 bg-purple-900 bg-opacity-30' : 'border-gray-600'}`}
      >
        <p className="font-medium text-sm mb-3">Solid Color</p>
        <div className="flex justify-center items-center gap-2 flex-wrap">
            {colors.map(color => (
                <button
                    key={color.name}
                    title={color.name}
                    onClick={() => onSelect(color.hex)}
                    className={`w-8 h-8 rounded-full border-2 border-gray-500 transition focus:outline-none ${selected === color.hex ? 'ring-2 ring-offset-2 ring-offset-gray-800 ring-white' : ''}`}
                    style={{ backgroundColor: color.hex }}
                    aria-label={`Select ${color.name} background`}
                />
            ))}
        </div>
      </div>
    </div>
  </div>
);

interface ActionButtonsProps {
  isLoading: boolean;
  isDisabled: boolean;
  onGenerate: () => void;
  onClear: () => void;
  generateButtonText: string;
}

const ActionButtons: React.FC<ActionButtonsProps> = ({ isLoading, isDisabled, onGenerate, onClear, generateButtonText }) => (
    <div className="flex flex-col sm:flex-row gap-4 mt-8">
        <button
            onClick={onClear}
            className="w-full sm:w-auto flex items-center justify-center bg-gray-600 text-white font-bold py-3 px-6 rounded-md shadow-lg hover:bg-gray-700 disabled:bg-gray-500 disabled:cursor-not-allowed transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 focus:ring-offset-gray-900 whitespace-nowrap"
        >
           <ClearIcon className="w-5 h-5 mr-2" />
           Clear Form
        </button>
        <button
            onClick={onGenerate}
            disabled={isDisabled || isLoading}
            className="w-full flex items-center justify-center bg-purple-600 text-white font-bold py-3 px-4 rounded-md shadow-lg hover:bg-purple-700 disabled:bg-gray-500 disabled:cursor-not-allowed transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 focus:ring-offset-gray-900"
        >
            {isLoading ? (
            <>
                <LoadingSpinner className="-ml-1 mr-3 h-5 w-5" />
                {'Generating...'}
            </>
            ) : (
            <>
                <SparklesIcon className="w-5 h-5 mr-2" />
                {generateButtonText}
            </>
            )}
        </button>
    </div>
);


export interface Result {
  name: string;
  images: string[];
}

export interface ExtendedResult {
    original: string;
    extensions: Partial<Record<ExtensionDirection, string[]>>;
}

interface ResultDisplayProps {
    results: Result[];
    extendedResult: ExtendedResult | null;
    isLoading: boolean;
    error: string | null;
    onDownloadAll: () => void;
}

const ExtendedImageViewer: React.FC<{ result: ExtendedResult }> = ({ result }) => {
    const Cell: React.FC<{ src?: string; className?: string }> = ({ src, className }) => (
        <div className={`aspect-square flex items-center justify-center bg-gray-800 ${className || ''}`}>
            {src ? <img src={src} className="w-full h-full object-cover" alt="extended artwork piece" /> : <div />}
        </div>
    );

    return (
        <div className="mt-6">
            <h3 className="text-xl font-semibold text-gray-200 mb-4 text-center">Extended Artwork Preview</h3>
            <div className="grid grid-cols-3 grid-rows-3 gap-1 bg-gray-900 p-2 rounded-lg max-w-lg mx-auto">
                <Cell /> {/* top-left */}
                <Cell src={result.extensions.top?.[0]} /> {/* top-center */}
                <Cell /> {/* top-right */}

                <Cell src={result.extensions.left?.[0]} /> {/* middle-left */}
                <Cell src={result.original} className="border-2 border-purple-500" /> {/* middle-center */}
                <Cell src={result.extensions.right?.[0]} /> {/* middle-right */}

                <Cell /> {/* bottom-left */}
                <Cell src={result.extensions.bottom?.[0]} /> {/* bottom-center */}
                <Cell /> {/* bottom-right */}
            </div>
        </div>
    );
};


const ResultDisplay: React.FC<ResultDisplayProps> = ({ results, extendedResult, isLoading, error, onDownloadAll }) => {
    const hasRegularResults = results.length > 0;
    const hasExtendedResult = extendedResult !== null;

    if (!isLoading && !hasRegularResults && !hasExtendedResult && !error) {
        return null;
    }

    const handleDownloadSingle = async (imageUrl: string, filename: string) => {
        try {
            const response = await fetch(imageUrl);
            const blob = await response.blob();
            const fileExtension = blob.type.split('/')[1] || 'png';
            
            const link = document.createElement('a');
            const url = URL.createObjectURL(blob);
            link.href = url;
            link.download = `${filename}.${fileExtension}`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (e) {
            console.error("Failed to download image:", e);
        }
    };

    return (
        <div className="mt-8">
            <h2 className="text-2xl font-bold mb-4 text-center">Generated Images</h2>
             {error && (
                <div className="bg-red-900 border border-red-700 text-red-200 px-4 py-3 rounded-md relative mb-6" role="alert">
                    <strong className="font-bold">Error: </strong>
                    <span className="block sm:inline">{error}</span>
                </div>
            )}
            {(hasRegularResults || hasExtendedResult) && (
                 <div className="flex justify-center">
                    <button
                        onClick={onDownloadAll}
                        className="flex items-center text-lg font-medium bg-purple-600 hover:bg-purple-700 text-white py-3 px-6 rounded-md transition"
                    >
                        <DownloadIcon className="w-5 h-5 mr-2" />
                        Download All Results as ZIP
                    </button>
                </div>
            )}
            {hasExtendedResult && <ExtendedImageViewer result={extendedResult} />}
            {hasRegularResults && (
                <div className="space-y-8 mt-8">
                    {results.map(({ name, images }, index) => (
                        <div key={name + index} id={`result-item-${index}`}>
                            <h3 className="text-xl font-semibold text-gray-200 mb-4">
                                Item: <span className="text-purple-400">{name}</span>
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                {images.map((imageSrc, imgIndex) => (
                                    <div key={imgIndex} className="group relative bg-gray-800 p-2 rounded-lg shadow-lg">
                                       <img src={imageSrc} alt={`Generated image for ${name} #${imgIndex + 1}`} className="rounded-md w-full h-full object-contain" />
                                       <button 
                                            onClick={() => handleDownloadSingle(imageSrc, `${name.replace(/\s+/g, '_')}_${imgIndex + 1}`)}
                                            className="absolute bottom-4 right-4 bg-black bg-opacity-60 text-white p-2 rounded-full opacity-0 group-hover:opacity-100 transition-opacity focus:opacity-100"
                                            aria-label="Download image"
                                       >
                                            <DownloadIcon className="w-5 h-5" />
                                       </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                 </div>
            )}
            {isLoading && !hasRegularResults && !hasExtendedResult && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
                    {[...Array(2)].map((_, i) => (
                        <div key={i} className="aspect-square bg-gray-700 rounded-lg animate-pulse"></div>
                    ))}
                </div>
            )}
        </div>
    );
};


interface FormatTogglerProps {
    format: DescriptionFormat;
    onFormatChange: (format: DescriptionFormat) => void;
}

const FormatToggler: React.FC<FormatTogglerProps> = ({ format, onFormatChange }) => (
    <div className="flex items-center p-0.5 bg-gray-700 rounded-md">
        <button
            onClick={() => onFormatChange('keywords')}
            className={`px-2 py-1 text-xs font-medium rounded ${format === 'keywords' ? 'bg-purple-600 text-white' : 'text-gray-300'}`}
        >
            Keywords
        </button>
        <button
            onClick={() => onFormatChange('json')}
            className={`px-2 py-1 text-xs font-medium rounded ${format === 'json' ? 'bg-purple-600 text-white' : 'text-gray-300'}`}
        >
            JSON
        </button>
    </div>
);

interface ToastNotificationProps {
  show: boolean;
  onClose: () => void;
  onDownload: () => void;
}

const ToastNotification: React.FC<ToastNotificationProps> = ({ show, onClose, onDownload }) => {
  if (!show) return null;
  return (
    <div className="fixed bottom-5 right-5 z-50 bg-gray-700 border border-purple-500 text-white p-4 rounded-lg shadow-2xl flex items-center gap-4 animate-fade-in-up">
      <div className="flex-shrink-0">
        <CheckCircleIcon className="w-6 h-6 text-green-400" />
      </div>
      <div className="flex-grow">
        <p className="font-bold">Generation Complete!</p>
        <p className="text-sm text-gray-300">All your assets are ready.</p>
      </div>
      <button 
        onClick={onDownload} 
        className="flex-shrink-0 bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold py-2 px-3 rounded-md transition"
      >
        Download All
      </button>
      <button onClick={onClose} className="text-gray-400 hover:text-white" aria-label="Close notification">
         <ClearIcon className="w-5 h-5" />
      </button>
    </div>
  );
};


// --- MAIN APP COMPONENT ---

export default function App() {
  const [activeTab, setActiveTab] = usePersistentState<ActiveTab>('app-active-tab', 'character');
  
  // Character State
  const [characterFiles, setCharacterFiles] = useState<FileWithReference[]>([]);
  const [characterGlobalRules, setCharacterGlobalRules] = usePersistentState<string>('character-global-rules', '');
  const [poses, setPoses] = usePersistentState<string[]>('character-poses', ['']);
  const [characterBackground, setCharacterBackground] = usePersistentState<BackgroundOption>('character-background', '#EC4899');

  // Asset State
  const [assetFiles, setAssetFiles] = useState<FileWithReference[]>([]);
  const [assetGlobalStyle, setAssetGlobalStyle] = usePersistentState<string>('asset-global-style', '');
  const [assetList, setAssetList] = usePersistentState<string>('asset-list', '');
  const [assetBackground, setAssetBackground] = usePersistentState<BackgroundOption>('asset-background', '#EC4899');

  // Background State
  const [backgroundFiles, setBackgroundFiles] = useState<FileWithReference[]>([]);
  const [backgroundDescription, setBackgroundDescription] = usePersistentState<string>('background-description', '');
  const [backgroundGenerationMode, setBackgroundGenerationMode] = usePersistentState<BackgroundGenerationMode>('background-mode', 'complete');
  const [backgroundExtensionDirections, setBackgroundExtensionDirections] = usePersistentState<ExtensionDirection[]>('background-extension-directions', []);
  const [backgroundParallaxEnabled, setBackgroundParallaxEnabled] = usePersistentState<boolean>('background-parallax', false);
  const [separatorBackground, setSeparatorBackground] = usePersistentState<BackgroundOption>('separator-background', 'transparent');
  const [extendedResult, setExtendedResult] = useState<ExtendedResult | null>(null);

  // Shared State
  const [results, setResults] = useState<Result[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isDescribingStyle, setIsDescribingStyle] = useState<boolean>(false);
  const [isDescribingCharacter, setIsDescribingCharacter] = useState<boolean>(false);
  const [currentlyGeneratingIndex, setCurrentlyGeneratingIndex] = useState<number | null>(null);
  const [completedGenerationIndices, setCompletedGenerationIndices] = useState<Set<number>>(new Set());
  const [showCompletionToast, setShowCompletionToast] = useState<boolean>(false);
  const [descriptionFormat, setDescriptionFormat] = usePersistentState<DescriptionFormat>('description-format', 'keywords');
  const [error, setError] = useState<string | null>(null);

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    setResults([]);
    setError(null);
    setExtendedResult(null);
  };

  const handleClear = () => {
    if (activeTab === 'character') {
        setCharacterFiles([]);
        setCharacterGlobalRules('');
        setPoses(['']);
        setCharacterBackground('#EC4899');
    } else if (activeTab === 'assets') {
        setAssetFiles([]);
        setAssetGlobalStyle('');
        setAssetList('');
        setAssetBackground('#EC4899');
    } else { // background tab
        setBackgroundFiles([]);
        setBackgroundDescription('');
        setBackgroundGenerationMode('complete');
        setBackgroundExtensionDirections([]);
        setBackgroundParallaxEnabled(false);
        setSeparatorBackground('transparent');
    }
    setResults([]);
    setExtendedResult(null);
    setError(null);
  };

  const handleDescribeCharacter = useCallback(async () => {
    if (characterFiles.length === 0) {
      setError("Please upload at least one character reference image first.");
      return;
    }
    setIsDescribingCharacter(true);
    setError(null);
    try {
      const description = await describeCharacterStyle(characterFiles, descriptionFormat);
      setCharacterGlobalRules(description);
    } catch (e: any) {
      setError(e.message || 'Failed to generate character description.');
    } finally {
      setIsDescribingCharacter(false);
    }
  }, [characterFiles, descriptionFormat, setCharacterGlobalRules]);

  const handleDescribeStyle = useCallback(async (files: FileWithReference[], setter: (val: string) => void) => {
    if (files.length === 0) {
      setError("Please upload at least one style reference image first.");
      return;
    }
    setIsDescribingStyle(true);
    setError(null);
    try {
      const description = await describeImageStyle(files, descriptionFormat);
      setter(description);
    } catch (e: any) {
      setError(e.message || 'Failed to generate style description.');
    } finally {
      setIsDescribingStyle(false);
    }
  }, [descriptionFormat]);

    const handleDownloadAllResultsZip = useCallback(async () => {
        if (typeof JSZip === 'undefined') {
            console.error('JSZip library is not loaded.');
            alert('Could not download as zip. JSZip library not found.');
            return;
        }
        
        const zip = new JSZip();
        let hasFiles = false;

        // Add regular results
        if (results.length > 0) {
            hasFiles = true;
            const regularFilePromises = results.flatMap(result => 
                result.images.map(async (src, i) => {
                    const response = await fetch(src);
                    const blob = await response.blob();
                    const fileExtension = blob.type.split('/')[1] || 'png';
                    const filename = `${result.name.replace(/\s+/g, '_')}/${result.name.replace(/\s+/g, '_')}_${i + 1}.${fileExtension}`;
                    zip.file(filename, blob);
                })
            );
            await Promise.all(regularFilePromises);
        }

        // Add extended results
        if (extendedResult) {
            hasFiles = true;
            const extendedFilePromises = Object.entries(extendedResult.extensions).flatMap(([direction, images]) =>
                images.map(async (src, i) => {
                    const response = await fetch(src);
                    const blob = await response.blob();
                    const fileExtension = blob.type.split('/')[1] || 'png';
                    const filename = `Extended_Artwork/extension_${direction}_${i + 1}.${fileExtension}`;
                    zip.file(filename, blob);
                })
            );
            // Also add the original image
            const originalResponse = await fetch(extendedResult.original);
            const originalBlob = await originalResponse.blob();
            const originalFileExtension = originalBlob.type.split('/')[1] || 'png';
            zip.file(`Extended_Artwork/original.${originalFileExtension}`, originalBlob);

            await Promise.all(extendedFilePromises);
        }
        
        if (!hasFiles) return;

        zip.generateAsync({ type: 'blob' }).then(content => {
            const link = document.createElement('a');
            const url = URL.createObjectURL(content);
            link.href = url;
            link.download = `Generated_Assets.zip`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        });
    }, [results, extendedResult]);

  const handleGenerate = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setResults([]);
    setExtendedResult(null);
    setCompletedGenerationIndices(new Set());
    setShowCompletionToast(false);
    
    if (activeTab === 'character') {
      try {
        const validPoses = poses.map(p => p.trim()).filter(p => p);
        if (validPoses.length === 0) {
            throw new Error("Please enter at least one pose description.");
        }
        
        const newResults: Result[] = [];
        for (let i = 0; i < validPoses.length; i++) {
            setCurrentlyGeneratingIndex(i);
            const pose = validPoses[i];
            const generatedImages = await generateCharacterPose(characterFiles, pose, characterBackground, characterGlobalRules);
            const newResult: Result = { name: pose, images: generatedImages };
            newResults.push(newResult);
            setResults([...newResults]); // Update results incrementally
        }
        setShowCompletionToast(true);
      } catch (e: any) {
        setError(e.message || 'An unexpected error occurred during character generation.');
      }
    } else if (activeTab === 'assets') {
      try {
        const assetsToGenerate = assetList.split('\n').map(a => a.trim()).filter(a => a);
        if (assetsToGenerate.length === 0) {
            throw new Error("Please list at least one asset to generate.");
        }
        
        const newResults: Result[] = [];
        const newCompletedIndices = new Set<number>();
        
        for (let i = 0; i < assetsToGenerate.length; i++) {
            setCurrentlyGeneratingIndex(i);
            const asset = assetsToGenerate[i];
            
            try {
                const generatedImages = await generateGameAsset(assetFiles, asset, assetBackground, assetGlobalStyle);
                const newResult: Result = { name: asset, images: generatedImages };
                newResults.push(newResult);
                setResults([...newResults]);
                
                newCompletedIndices.add(i);
                setCompletedGenerationIndices(new Set(newCompletedIndices));
            } catch (generationError: any) {
                 // If one asset fails, report it and continue
                console.error(`Failed to generate asset "${asset}":`, generationError);
                setError(`Failed to generate "${asset}": ${generationError.message}`);
                // Still mark as "completed" to move on
                newCompletedIndices.add(i);
                setCompletedGenerationIndices(new Set(newCompletedIndices));
            }
        }
        setShowCompletionToast(true);
      } catch (e: any) {
        setError(e.message || 'An unexpected error occurred during asset generation.');
      }
    } else { // 'background' tab
        try {
            if (backgroundGenerationMode === 'complete') {
                const generatedResults = await generateBackground(backgroundFiles, backgroundDescription, backgroundParallaxEnabled);
                setResults(generatedResults);
            } else if (backgroundGenerationMode === 'extend') {
                if (!backgroundFiles[0]?.file || backgroundExtensionDirections.length === 0) {
                    throw new Error("Please upload an image to extend and select at least one direction.");
                }
                const originalImageUrl = URL.createObjectURL(backgroundFiles[0].file);
                
                const extensionPromises = backgroundExtensionDirections.map(direction => 
                    extendImage(backgroundFiles[0].file, backgroundDescription, direction)
                    .then(images => ({ direction, images }))
                );

                const settledResults = await Promise.all(extensionPromises);
                
                const newExtendedResult: ExtendedResult = {
                    original: originalImageUrl,
                    extensions: {},
                };

                settledResults.forEach(res => {
                    newExtendedResult.extensions[res.direction] = res.images;
                });
                
                setExtendedResult(newExtendedResult);

            } else if (backgroundGenerationMode === 'separator') {
                if (!backgroundFiles[0]?.file) {
                    throw new Error("Please upload an image to separate into layers.");
                }
                const separatedLayers = await analyzeAndSeparateLayers(backgroundFiles[0].file, separatorBackground);
                setResults(separatedLayers);
            }
            setShowCompletionToast(true);
        } catch (e: any) {
             setError(e.message || 'An unexpected error occurred during background generation.');
        }
    }
    
    setIsLoading(false);
    setCurrentlyGeneratingIndex(null);
  }, [
      activeTab, 
      poses, characterFiles, characterBackground, characterGlobalRules,
      assetList, assetFiles, assetBackground, assetGlobalStyle,
      backgroundFiles, backgroundDescription, backgroundGenerationMode, backgroundExtensionDirections, backgroundParallaxEnabled, separatorBackground
  ]);

  const handleScrollToResult = (index: number) => {
    const element = document.getElementById(`result-item-${index}`);
    element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const canGenerateCharacter = characterFiles.length > 0 && poses.some(p => p.trim().length > 0);
  const canGenerateAsset = assetList.trim().length > 0;
  const canGenerateBackground = 
    (backgroundGenerationMode === 'complete' && backgroundDescription.trim().length > 0) ||
    (backgroundGenerationMode === 'extend' && backgroundFiles.length > 0 && backgroundExtensionDirections.length > 0) ||
    (backgroundGenerationMode === 'separator' && backgroundFiles.length > 0);
  
  const canGenerate = (activeTab === 'character' && canGenerateCharacter) || (activeTab === 'assets' && canGenerateAsset) || (activeTab === 'background' && canGenerateBackground);


  const describeCharacterButton = (
    <div className="flex items-center gap-2">
      <FormatToggler format={descriptionFormat} onFormatChange={setDescriptionFormat} />
      <button
        onClick={handleDescribeCharacter}
        disabled={isDescribingCharacter || characterFiles.length === 0}
        className="flex items-center text-xs font-semibold text-purple-400 hover:text-purple-300 transition disabled:text-gray-500 disabled:cursor-not-allowed"
        title="Auto-describe style from reference images"
      >
        {isDescribingCharacter ? <LoadingSpinner className="w-4 h-4" /> : <SparklesIcon className="w-4 h-4" />}
        <span className="ml-1">Auto-describe</span>
      </button>
    </div>
  );

  const describeStyleButton = (files: FileWithReference[], setter: (v: string) => void) => (
     <div className="flex items-center gap-2">
      <FormatToggler format={descriptionFormat} onFormatChange={setDescriptionFormat} />
      <button
        onClick={() => handleDescribeStyle(files, setter)}
        disabled={isDescribingStyle || files.length === 0}
        className="flex items-center text-xs font-semibold text-purple-400 hover:text-purple-300 transition disabled:text-gray-500 disabled:cursor-not-allowed"
        title="Auto-describe style from reference images"
      >
        {isDescribingStyle ? <LoadingSpinner className="w-4 h-4" /> : <SparklesIcon className="w-4 h-4" />}
        <span className="ml-1">Auto-describe</span>
      </button>
    </div>
  );

  const extensionDirections: ExtensionDirection[] = ['top', 'left', 'right', 'bottom'];

  const toggleExtensionDirection = (direction: ExtensionDirection) => {
    setBackgroundExtensionDirections(prev => 
        prev.includes(direction) 
            ? prev.filter(d => d !== direction) 
            : [...prev, direction]
    );
  };


  return (
    <div className="bg-gray-900 text-white min-h-screen font-sans antialiased">
      <main className="container mx-auto px-4 py-8 sm:py-12">
        <Header />
        <div className="max-w-2xl mx-auto mt-10">
          <div className="bg-gray-800 rounded-xl p-6 sm:p-8 shadow-2xl border border-gray-700">
            <TabSelector activeTab={activeTab} onTabChange={handleTabChange} />
            <div className="mt-8 space-y-8">
              {activeTab === 'character' && (
                <>
                  <ImageUploader 
                    files={characterFiles} 
                    onFilesChange={setCharacterFiles} 
                    title="1. Upload Character Images & References"
                    description="Add character sheets, style references, items, etc."
                  />
                  <GlobalRulesInput 
                    rules={characterGlobalRules} 
                    onRulesChange={setCharacterGlobalRules} 
                    title="2. Global Rules & Style Guide (Optional)"
                    placeholder="e.g., cel-shaded art style, always include a smiling expression, character wears a red scarf."
                    extraAction={describeCharacterButton}
                  />
                  <PresetSelector
                    presets={characterPresets}
                    onSelect={(value) => setPoses(value)}
                    label="Apply a Pose Preset"
                  />
                  <PoseInputList 
                    poses={poses} 
                    onPosesChange={setPoses} 
                    isLoading={isLoading}
                    currentlyGeneratingIndex={currentlyGeneratingIndex}
                  />
                  <BackgroundSelector selected={characterBackground} onSelect={setCharacterBackground} />
                </>
              )}
              {activeTab === 'assets' && (
                <>
                  <ImageUploader 
                    files={assetFiles} 
                    onFilesChange={setAssetFiles} 
                    title="1. Upload Style & Item References"
                    description="Upload images that define the art style, colors, or specific items."
                  />
                   <GlobalRulesInput 
                    rules={assetGlobalStyle} 
                    onRulesChange={setAssetGlobalStyle}
                    title="2. Overall Style & Theme (Optional)"
                    placeholder="e.g., isometric view, pixel art style, vibrant fantasy color palette."
                    extraAction={describeStyleButton(assetFiles, setAssetGlobalStyle)}
                  />
                  <PresetSelector
                    presets={assetPresets}
                    onSelect={(value) => setAssetList(value)}
                    label="Apply an Asset Preset"
                   />
                   {isLoading ? (
                        <AssetGenerationStatus 
                            assetList={assetList} 
                            currentlyGeneratingIndex={currentlyGeneratingIndex} 
                            completedIndices={completedGenerationIndices}
                            onItemClick={handleScrollToResult}
                        />
                   ) : (
                        <AssetListInput assetList={assetList} onAssetListChange={setAssetList} />
                   )}
                  <BackgroundSelector selected={assetBackground} onSelect={setAssetBackground} />
                </>
              )}
               {activeTab === 'background' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">1. Select Mode</label>
                    <div className="grid grid-cols-3 p-1 bg-gray-700 rounded-lg">
                      <button onClick={() => setBackgroundGenerationMode('complete')} className={`px-4 py-2 text-sm font-medium rounded-md transition ${backgroundGenerationMode === 'complete' ? 'bg-purple-600 text-white' : 'text-gray-300'}`}>Generate</button>
                      <button onClick={() => setBackgroundGenerationMode('extend')} className={`px-4 py-2 text-sm font-medium rounded-md transition ${backgroundGenerationMode === 'extend' ? 'bg-purple-600 text-white' : 'text-gray-300'}`}>Extend</button>
                      <button onClick={() => setBackgroundGenerationMode('separator')} className={`px-4 py-2 text-sm font-medium rounded-md transition ${backgroundGenerationMode === 'separator' ? 'bg-purple-600 text-white' : 'text-gray-300'}`}>Separator</button>
                    </div>
                  </div>
                  <ImageUploader 
                    files={backgroundFiles} 
                    onFilesChange={setBackgroundFiles} 
                    title={
                        backgroundGenerationMode === 'complete' ? "2. Upload Style References (Optional)" :
                        backgroundGenerationMode === 'extend' ? "2. Upload Image to Extend" : "2. Upload Image to Separate"
                    }
                    description={
                        backgroundGenerationMode === 'complete' ? "Images that define the art style of the background." :
                        backgroundGenerationMode === 'extend' ? "Select the single image you want to pan from." : "Select the image to deconstruct into layers."
                    }
                    isMultiple={backgroundGenerationMode === 'complete'}
                  />
                  {backgroundGenerationMode !== 'separator' && 
                    <GlobalRulesInput
                        rules={backgroundDescription}
                        onRulesChange={setBackgroundDescription}
                        title="3. Describe the Scene"
                        placeholder={backgroundGenerationMode === 'complete' ? "e.g., A magical forest at twilight..." : "e.g., More of the same forest, with a creek."}
                        extraAction={describeStyleButton(backgroundFiles, setBackgroundDescription)}
                        rows={3}
                    />
                  }
                  {backgroundGenerationMode === 'extend' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">4. Choose Direction(s) to Extend</label>
                        <div className="grid grid-cols-4 gap-2">
                            {extensionDirections.map(dir => (
                                <button
                                    key={dir}
                                    onClick={() => toggleExtensionDirection(dir)}
                                    className={`capitalize py-2 px-4 text-sm font-medium rounded-md transition border-2 ${backgroundExtensionDirections.includes(dir) ? 'bg-purple-600 border-purple-500 text-white' : 'bg-gray-700 border-gray-600 text-gray-300 hover:border-gray-500'}`}
                                >
                                    {dir}
                                </button>
                            ))}
                        </div>
                    </div>
                  )}
                  {backgroundGenerationMode === 'complete' && (
                     <div>
                        <label className="flex items-center space-x-3 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={backgroundParallaxEnabled}
                                onChange={(e) => setBackgroundParallaxEnabled(e.target.checked)}
                                className="form-checkbox h-5 w-5 bg-gray-700 border-gray-600 rounded text-purple-600 focus:ring-purple-500"
                            />
                            <span className="text-sm font-medium text-gray-300">Separate Parallax Layers (Foreground, Middleground, Background)</span>
                        </label>
                    </div>
                  )}
                   {backgroundGenerationMode === 'separator' && (
                     <BackgroundSelector selected={separatorBackground} onSelect={setSeparatorBackground} />
                   )}
                </>
              )}
              <ActionButtons
                isLoading={isLoading}
                isDisabled={!canGenerate}
                onGenerate={handleGenerate}
                onClear={handleClear}
                generateButtonText={
                  activeTab === 'character' ? 'Generate Poses' : 
                  activeTab === 'assets' ? 'Generate Assets' : 'Generate Background'
                }
              />
            </div>
          </div>

          <ResultDisplay
            isLoading={isLoading}
            error={error}
            results={results}
            extendedResult={extendedResult}
            onDownloadAll={handleDownloadAllResultsZip}
          />
        </div>
      </main>
      <ToastNotification 
        show={showCompletionToast} 
        onClose={() => setShowCompletionToast(false)} 
        onDownload={() => {
            handleDownloadAllResultsZip();
            setShowCompletionToast(false);
        }}
      />
    </div>
  );
}
