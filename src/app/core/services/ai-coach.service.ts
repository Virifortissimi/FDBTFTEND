import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AiCoachMessage {
    role: 'assistant' | 'user';
    content: string;
    createdAt: string;
}

interface AiCoachResponse {
    success: boolean;
    data?: { reply: string };
    errors?: string[];
}

/** How many earlier turns are sent for context. The server keeps the most recent 8. */
const HISTORY_TURNS = 8;

@Injectable({
    providedIn: 'root'
})
export class AiCoachService {
    private readonly apiUrl = `${environment.apiUrl}/ai-coach`;

    constructor(private http: HttpClient) { }

    /**
     * Sends the latest message plus recent conversation turns to the AI Coach.
     * The coaching instructions and the plan check both live on the server.
     *
     * @param messages the conversation so far, ending with the message being sent
     * @param latestUserMessage the message being sent
     */
    async ask(messages: AiCoachMessage[], latestUserMessage: string): Promise<string> {
        const history = messages
            .slice(0, -1)
            .slice(-HISTORY_TURNS)
            .map(message => ({ role: message.role, content: message.content }));

        try {
            const response = await firstValueFrom(
                this.http.post<AiCoachResponse>(`${this.apiUrl}/messages`, {
                    message: latestUserMessage,
                    history
                })
            );

            if (!response?.success || !response.data?.reply) {
                throw new Error(response?.errors?.[0] || 'Unable to reach the AI Coach right now.');
            }

            return response.data.reply;
        } catch (error) {
            if (error instanceof HttpErrorResponse) {
                const serverMessage = error.error?.errors?.[0] ?? error.error?.message;
                throw new Error(serverMessage || 'Unable to reach the AI Coach right now.');
            }

            throw error;
        }
    }
}
