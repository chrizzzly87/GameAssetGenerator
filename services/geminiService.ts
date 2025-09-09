import { GoogleGenAI, Modality, GenerateContentResponse, Type } from "@google/genai";
import type { BackgroundOption, FileWithReference, ExtensionDirection } from '../types';
import type { Result } from "../App"; // Result type is defined in App.tsx

// This check is to prevent crashing in environments where process.env is not defined.
const apiKey = typeof process !== 'undefined' ? process.env.API_KEY : undefined;
if (!apiKey) {
    // In a real app, you might want to show a message to the user or disable the feature.
    // For this example, we throw an error to make the issue clear during development.
    console.error("API_KEY environment variable not set. The application will not be able to generate images.");
}

const ai = new GoogleGenAI({ apiKey: apiKey || "" });

const fileToGenerativePart = async (file: File) => {
    const base64EncodedData = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(file);
    });
    return {
        inlineData: {
            data: base64EncodedData,
            mimeType: file.type,
        },
    };
};

const executeStyleDescriptionRequest = async (imageFiles: FileWithReference[], prompt: string, format: 'keywords' | 'json'): Promise<string> => {
     if (!apiKey) {
        throw new Error("API Key is not configured.");
    }
    if (imageFiles.length === 0) {
        throw new Error("Please upload at least one style reference image first.");
    }

    const imageParts = await Promise.all(
        imageFiles.map(f => fileToGenerativePart(f.file))
    );

    const textPart = { text: prompt };
    const parts = [...imageParts, textPart];
    
    const schema = {
        type: Type.OBJECT,
        properties: {
            art_style: { type: Type.STRING, description: "Primary art style, e.g., cel-shaded, painterly, pixel art, vector." },
            perspective: { type: Type.STRING, description: "The camera or view perspective, e.g., isometric, top-down, front-facing, 2.5D, side-scroller." },
            line_work: { type: Type.STRING, description: "Description of outlines and contours, e.g., clean outlines, thick outlines, no outlines, sketchy." },
            color_palette_description: { type: Type.STRING, description: "A brief description of the color palette, e.g., vibrant fantasy, muted and realistic, pastel, high-contrast." },
            dominant_colors: { type: Type.ARRAY, items: { type: Type.STRING }, description: "A list of dominant color names or hex codes found in the image." },
            shading_style: { type: Type.STRING, description: "The style of shading used, e.g., flat colors, soft gradients, cel shading, detailed rendering." },
            mood: { type: Type.STRING, description: "The overall mood or vibe, e.g., cheerful, dark, retro, whimsical, serious." },
        }
    };

    try {
        const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts },
            ...(format === 'json' && {
                config: {
                    responseMimeType: "application/json",
                    responseSchema: schema,
                }
            })
        });

        let textResponse = response.text?.trim();
        if (!textResponse) {
            throw new Error("The model did not return a description. It may have refused the request.");
        }
        
        if (format === 'json') {
             try {
                // The model returns a string, so we parse and re-stringify to format it nicely.
                const jsonObj = JSON.parse(textResponse);
                textResponse = JSON.stringify(jsonObj, null, 2);
            } catch (e) {
                console.error("Failed to parse JSON response from model, returning raw text:", e);
            }
        }

        return textResponse;
    } catch (error) {
        console.error("Error during style description:", error);
        const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
        throw new Error(errorMessage);
    }
}

export const describeCharacterStyle = async (imageFiles: FileWithReference[], format: 'keywords' | 'json'): Promise<string> => {
    const prompt = format === 'keywords'
        ? `Analyze the provided character image(s). Generate a comma-separated list of descriptive keywords detailing the art style, character design, and clothing. Focus on precise terms useful for an AI image generator. Keywords should cover: Art Style (e.g., cel-shaded, anime), Design (e.g., hair color, eye style), Clothing (e.g., full outfit description), and Mood (e.g., cheerful, serious).`
        : `Analyze the provided character image(s) and describe the art style and character features by filling out the provided JSON schema.`;
    return executeStyleDescriptionRequest(imageFiles, prompt, format);
};

export const describeImageStyle = async (imageFiles: FileWithReference[], format: 'keywords' | 'json'): Promise<string> => {
    const prompt = format === 'keywords'
        ? `Analyze the provided image(s). Generate a comma-separated list of descriptive keywords detailing the art style. Focus on precise terms useful for an AI image generator. Keywords should cover: Style (e.g., pixel art, painterly), Perspective (e.g., isometric, top-down, 2.5D), Line Work (e.g., clean outlines, no outlines), Color (e.g., vibrant palette, muted), and Mood (e.g., whimsical, retro).`
        : `Analyze the provided asset image(s) and describe the art style by filling out the provided JSON schema.`;
    return executeStyleDescriptionRequest(imageFiles, prompt, format);
};


const executeGenerationRequest = async (parts: any[]): Promise<string[]> => {
    if (!apiKey) {
        throw new Error("API Key is not configured. Please set the API_KEY environment variable.");
    }
    
    try {
        const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image-preview',
            contents: { parts },
            config: {
                responseModalities: [Modality.IMAGE, Modality.TEXT],
            },
        });

        const generatedImages: string[] = [];
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                const base64ImageBytes = part.inlineData.data;
                const imageUrl = `data:${part.inlineData.mimeType};base64,${base64ImageBytes}`;
                generatedImages.push(imageUrl);
            }
        }

        if (generatedImages.length === 0) {
            const textResponse = response.text?.trim();
            const refusalMessage = textResponse ? ` The model responded: "${textResponse}"` : "The model may have refused the request due to safety policies.";
            throw new Error(`The model did not return an image.${refusalMessage}`);
        }

        return generatedImages;
    } catch (error) {
        console.error("Error during image generation:", error);
        const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
        throw new Error(errorMessage);
    }
};

const getBackgroundPrompt = (background: BackgroundOption): string => {
    if (background === 'transparent') {
        return 'a fully transparent background (alpha channel)';
    }
    const colorMap: { [key: string]: string } = {
        '#EC4899': 'pink',
        '#FFFFFF': 'white',
        '#000000': 'black',
        '#6B7280': 'gray',
        '#22C55E': 'green',
    };
    const colorName = colorMap[background] || background;
    return `a solid, vibrant, flat ${colorName} background`;
};


export const generateCharacterPose = async (
    imageFiles: FileWithReference[],
    poseDescription: string,
    background: BackgroundOption,
    globalRules: string
): Promise<string[]> => {
    if (imageFiles.length === 0) {
        throw new Error("At least one reference image must be provided.");
    }

    const imageParts = await Promise.all(
        imageFiles.map(f => fileToGenerativePart(f.file))
    );
    
    const backgroundPrompt = getBackgroundPrompt(background);
    
    const mainReferenceText = `The first image provided is the primary reference of the game character. The character's design, colors, and key features from this image must be preserved exactly. Its reference description is: "${imageFiles[0].description}".`;
    
    const otherReferencesText = imageFiles.slice(1).map((file, index) => 
        `Image ${index + 2} is a supplementary reference for: "${file.description}".`
    ).join(' ');

    const globalRulesText = globalRules.trim() ? `Apply these global rules to the generated image: "${globalRules.trim()}"` : '';

    const poseText = `Generate a new high-quality image of this character performing the following pose or expression: "${poseDescription}".`;
    const styleText = "The character should be the main focus, rendered in a clean, digital art style.";
    const backgroundText = `The new image must have ${backgroundPrompt}.`;
    
    const fullPrompt = [
        mainReferenceText,
        otherReferencesText,
        globalRulesText,
        poseText,
        styleText,
        backgroundText
    ].filter(Boolean).join(' ');
    
    const textPart = { text: fullPrompt };

    return executeGenerationRequest([...imageParts, textPart]);
};


export const generateGameAsset = async (
    imageFiles: FileWithReference[],
    assetDescription: string,
    background: BackgroundOption,
    globalStyle: string
): Promise<string[]> => {
    const imageParts = await Promise.all(
        imageFiles.map(f => fileToGenerativePart(f.file))
    );

    const backgroundPrompt = getBackgroundPrompt(background);

    const referenceText = imageFiles.map((file, index) =>
        `Image ${index + 1} is a style reference for: "${file.description}".`
    ).join(' ');

    const globalStyleText = globalStyle.trim() ? `Apply these overall style rules: "${globalStyle.trim()}"` : '';

    const assetText = `Generate a high-quality game asset of a "${assetDescription}".`;
    const styleText = "The asset should be the main focus, rendered in a clean, digital art style suitable for a game. It should be presented clearly, often from an isometric or front-facing perspective unless specified otherwise.";
    const backgroundText = `The asset must have ${backgroundPrompt}.`;

    const fullPrompt = [
        referenceText,
        globalStyleText,
        assetText,
        styleText,
        backgroundText
    ].filter(Boolean).join(' ');
    
    const textPart = { text: fullPrompt };

    return executeGenerationRequest([...imageParts, textPart]);
};


export const generateBackground = async (
    imageFiles: FileWithReference[],
    description: string,
    separateLayers: boolean
): Promise<Result[]> => {
    const imageParts = await Promise.all(
        imageFiles.map(f => fileToGenerativePart(f.file))
    );

    const referenceText = imageFiles.length > 0
        ? `Use the provided image(s) as a strong style reference for the art style, color palette, and mood.`
        : '';
    
    if (!separateLayers) {
        const fullPrompt = `Generate a high-quality, complete game background. ${referenceText} The scene should be described as: "${description}".`;
        const textPart = { text: fullPrompt };
        const images = await executeGenerationRequest([...imageParts, textPart]);
        return [{ name: description, images }];
    } else {
        // Parallel requests for each layer
        const layers = ['Foreground', 'Middleground', 'Background'];
        const layerPrompts = {
            'Foreground': `Generate ONLY the FOREGROUND layer for a game background. ${referenceText} The overall scene is "${description}". This layer should contain elements closest to the camera (e.g., nearby rocks, large leaves, foreground grass). The rest of the image MUST be a fully transparent background (alpha channel).`,
            'Middleground': `Generate ONLY the MIDDLEGROUND layer for a game background. ${referenceText} The overall scene is "${description}". This layer contains the main subject matter (e.g., trees, buildings, hills). The rest of the image MUST be a fully transparent background (alpha channel).`,
            'Background': `Generate ONLY the BACKGROUND layer for a game background. ${referenceText} The overall scene is "${description}". This layer contains elements furthest from the camera (e.g., sky, distant mountains, clouds). The rest of the image MUST be a fully transparent background (alpha channel).`,
        };

        const promises = layers.map(async (layer) => {
            const textPart = { text: layerPrompts[layer as keyof typeof layerPrompts] };
            const images = await executeGenerationRequest([...imageParts, textPart]);
            return { name: `${layer} Layer`, images };
        });
        
        return await Promise.all(promises);
    }
};

export const extendImage = async (
    imageFile: File,
    description: string,
    direction: ExtensionDirection
): Promise<string[]> => {
    const imagePart = await fileToGenerativePart(imageFile);

    const prompt = `
        You are an expert AI image outpainter. Your goal is to extend the canvas of the provided image to the **${direction}**.
        The new section must perfectly and seamlessly blend with the edge of the original image, matching the exact art style, lighting, color palette, and texture.
        The content of the new, extended section should be: "${description}".
        Do not alter the original image area. Only generate new pixels in the extended region.
        Ensure there is a small, natural-looking overlap (about 10-20 pixels) to aid in post-processing.
    `;
    
    const textPart = { text: prompt };
    return executeGenerationRequest([imagePart, textPart]);
};

export const analyzeAndSeparateLayers = async (imageFile: File, background: BackgroundOption): Promise<Result[]> => {
    const imagePart = await fileToGenerativePart(imageFile);
    const backgroundPrompt = getBackgroundPrompt(background);

    // Step 1: Analyze the image to identify layers
    const analysisPrompt = { text: `Analyze the provided game background image. Identify the distinct parallax layers based on depth. Return a JSON object with a single key "layers" which is an array of strings, where each string is a concise name for a layer, ordered from foreground to background. For example: { "layers": ["Foreground bushes", "Midground trees", "Distant mountains", "Sky"] }` };
    
    const analysisResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: { parts: [imagePart, analysisPrompt] },
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    layers: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING }
                    }
                }
            },
        }
    });

    const analysisResult = JSON.parse(analysisResponse.text);
    const identifiedLayers: string[] = analysisResult.layers;

    if (!identifiedLayers || identifiedLayers.length === 0) {
        throw new Error("The model could not identify any distinct layers in the image.");
    }

    // Step 2: Extract each identified layer in parallel
    const extractionPromises = identifiedLayers.map(async (layerName) => {
        const extractionPrompt = { text: `From the original image provided, perfectly extract ONLY the elements belonging to the "${layerName}" layer. All other parts of the image that are NOT part of the "${layerName}" layer must be made into ${backgroundPrompt}.` };
        const images = await executeGenerationRequest([imagePart, extractionPrompt]);
        return { name: layerName, images };
    });

    return Promise.all(extractionPromises);
};
