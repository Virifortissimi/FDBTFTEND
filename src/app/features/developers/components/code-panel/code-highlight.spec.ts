import { tokenizeCode } from './code-highlight';

describe('tokenizeCode', () => {
    const kinds = (code: string, language: Parameters<typeof tokenizeCode>[1]) =>
        tokenizeCode(code, language).filter(token => token.kind !== 'plain').map(token => `${token.kind}:${token.text}`);

    it('keeps every character of the input', () => {
        const code = `const response = await fetch('https://x', { headers: { 'X-API-Key': key } });`;
        expect(tokenizeCode(code, 'javascript').map(token => token.text).join('')).toBe(code);
    });

    it('marks JSON keys, strings, numbers and literals', () => {
        expect(kinds('{ "ok": true, "name": "Jollof", "servings": 4, "imageUrl": null }', 'json')).toEqual([
            'key:"ok"', 'literal:true', 'key:"name"', 'string:"Jollof"', 'key:"servings"', 'number:4', 'key:"imageUrl"', 'literal:null'
        ]);
    });

    it('marks cURL flags and comments', () => {
        expect(kinds(`# check\ncurl 'https://x' \\\n  --header 'X-API-Key: k'`, 'bash')).toEqual([
            'comment:# check', 'keyword:curl', "string:'https://x'", 'flag:--header', "string:'X-API-Key: k'"
        ]);
    });

    it('marks HTTP header names', () => {
        expect(kinds('Retry-After: 42', 'http')).toEqual(['key:Retry-After', 'number:42']);
    });

    it('returns plain text untouched', () => {
        expect(tokenizeCode('<b>', 'text')).toEqual([{ text: '<b>', kind: 'plain' }]);
    });
});
