/**
 * Writes the starter code for a library problem in every language: an empty function to
 * fill in, and the lines that read its arguments and print its answer.
 *
 * Argument types: "int", "ints" and "words" (separated by spaces), "text" (a whole line),
 * and "lines" (all the lines that are left). Return types: "int", "ints", "text", "bool".
 */

const TODO = 'Write your solution here.';

const snakeCase = (name) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const indent = (lines) => lines.map((line) => (line ? `    ${line}` : line));
const file = (lines) => `${lines.join('\n')}\n`;

function javascript({ name, args, returns }) {
    const read = {
        int: (line) => `Number(${line})`,
        ints: (line) => `${line}.split(" ").map(Number)`,
        text: (line) => line,
        words: (line) => `${line}.split(" ")`,
    };
    const empty = { int: '0', ints: '[]', text: '""', bool: 'false' };
    const call = `${name}(${args.map((arg) => arg.name).join(', ')})`;
    return file([
        `function ${call} {`,
        ...indent([`// ${TODO}`, `return ${empty[returns]};`]),
        '}',
        '',
        'const lines = require("fs").readFileSync(0, "utf8").split("\\n");',
        ...args.map((arg, i) =>
            arg.type === 'lines'
                ? `const ${arg.name} = lines${i ? `.slice(${i})` : ''}.filter(Boolean);`
                : `const ${arg.name} = ${read[arg.type](`lines[${i}]`)};`
        ),
        `console.log(${call}${returns === 'ints' ? '.join(" ")' : ''});`,
    ]);
}

function python({ name, args, returns }) {
    const read = {
        int: 'int(input())',
        ints: '[int(number) for number in input().split()]',
        text: 'input()',
        words: 'input().split()',
        lines: 'sys.stdin.read().split()',
    };
    const empty = { int: '0', ints: '[]', text: '""', bool: 'False' };
    const names = args.map((arg) => snakeCase(arg.name));
    const call = `${snakeCase(name)}(${names.join(', ')})`;
    const print = { ints: `print(*${call})`, bool: `print("true" if ${call} else "false")` };
    return file([
        ...(args.some((arg) => arg.type === 'lines') ? ['import sys', '', ''] : []),
        `def ${call}:`,
        ...indent([`# ${TODO}`, `return ${empty[returns]}`]),
        '',
        '',
        ...args.map((arg, i) => `${names[i]} = ${read[arg.type]}`),
        print[returns] ?? `print(${call})`,
    ]);
}

function c({ name, args, returns }) {
    const uses = (type) => args.some((arg) => arg.type === type);
    const parameters = {
        int: (arg) => [`int ${arg}`],
        ints: (arg) => [`const int *${arg}`, `int ${arg}_count`],
        text: (arg) => [`const char *${arg}`],
        words: (arg) => [`char **${arg}`, `int ${arg}_count`],
        lines: (arg) => [`char ${arg}[][MAX_WIDTH]`, `int ${arg}_count`],
    };
    const read = {
        int: (arg) => [`int ${arg} = atoi(read_line());`],
        ints: (arg) => [`static int ${arg}[MAX_COUNT];`, `int ${arg}_count = read_numbers(${arg});`],
        text: (arg) => [`const char *${arg} = read_line();`],
        words: (arg) => [`static char *${arg}[MAX_COUNT];`, `int ${arg}_count = read_words(${arg});`],
        lines: (arg) => [
            `static char ${arg}[MAX_COUNT][MAX_WIDTH];`,
            `int ${arg}_count = 0;`,
            `while (${arg}_count < MAX_COUNT && scanf("%255s", ${arg}[${arg}_count]) == 1) ${arg}_count++;`,
        ],
    };
    const names = args.map((arg) => snakeCase(arg.name));
    const passed = args.flatMap(({ type }, i) =>
        ['int', 'text'].includes(type) ? [names[i]] : [names[i], `${names[i]}_count`]
    );
    const fn = snakeCase(name);
    const extra = { ints: ['int *result'], text: ['char *result'] }[returns] ?? [];
    const signature = [...args.flatMap(({ type }, i) => parameters[type](names[i])), ...extra].join(', ');
    const call = `${fn}(${[...passed, ...(extra.length ? ['result'] : [])].join(', ')})`;
    const body = {
        int: ['return 0;'],
        bool: ['return false;'],
        ints: ['// Put the numbers in result, and return how many there are.', 'return 0;'],
        text: ['// Put the text in result.', "result[0] = '\\0';"],
    };
    const print = {
        int: [`printf("%d\\n", ${call});`],
        bool: [`puts(${call} ? "true" : "false");`],
        ints: [
            'static int result[MAX_COUNT];',
            `int result_count = ${call};`,
            'for (int i = 0; i < result_count; i++) printf(i ? " %d" : "%d", result[i]);',
            'printf("\\n");',
        ],
        text: ['static char result[MAX_LINE];', `${call};`, 'puts(result);'],
    };
    return file([
        ...(returns === 'bool' ? ['#include <stdbool.h>'] : []),
        '#include <stdio.h>',
        '#include <stdlib.h>',
        '#include <string.h>',
        '',
        '#define MAX_COUNT 1000000',
        uses('lines') ? '#define MAX_WIDTH 256' : '#define MAX_LINE 10000000',
        '',
        `${{ int: 'int', bool: 'bool', ints: 'int', text: 'void' }[returns]} ${fn}(${signature}) {`,
        ...indent([`// ${TODO}`, ...body[returns]]),
        '}',
        '',
        ...(uses('lines')
            ? []
            : [
                  'static char *read_line(void) {',
                  ...indent([
                      'char *line = calloc(MAX_LINE, 1);',
                      'if (fgets(line, MAX_LINE, stdin)) line[strcspn(line, "\\n")] = \'\\0\';',
                      'return line;',
                  ]),
                  '}',
                  '',
              ]),
        ...(uses('ints') || uses('words')
            ? [
                  uses('words') ? 'static int read_words(char **words) {' : 'static int read_numbers(int *numbers) {',
                  ...indent([
                      'int count = 0;',
                      'for (char *word = strtok(read_line(), " "); word; word = strtok(NULL, " ")) {',
                      `    ${uses('words') ? 'words[count++] = word;' : 'numbers[count++] = atoi(word);'}`,
                      '}',
                      'return count;',
                  ]),
                  '}',
                  '',
              ]
            : []),
        'int main(void) {',
        ...indent([...args.flatMap(({ type }, i) => read[type](names[i])), ...print[returns], 'return 0;']),
        '}',
    ]);
}

function rust({ name, args, returns }) {
    const type = { int: 'i32', ints: '&[i32]', text: '&str', words: '&[String]', lines: '&[String]' };
    const read = {
        int: (arg) => [`let ${arg}: i32 = lines.next().unwrap().trim().parse().unwrap();`],
        ints: (arg) => [
            `let ${arg}: Vec<i32> = lines`,
            ...indent([
                '.next()',
                '.unwrap()',
                '.split_whitespace()',
                '.map(|n| n.parse().unwrap())',
                '.collect();',
            ]),
        ],
        text: (arg) => [`let ${arg} = lines.next().unwrap();`],
        words: (arg) => [
            `let ${arg}: Vec<String> = lines`,
            ...indent(['.next()', '.unwrap()', '.split_whitespace()', '.map(String::from)', '.collect();']),
        ],
        lines: (arg) => [`let ${arg}: Vec<String> = lines.filter(|line| !line.is_empty()).collect();`],
    };
    const result = {
        int: ['i32', '0'],
        ints: ['Vec<i32>', 'Vec::new()'],
        text: ['String', 'String::new()'],
        bool: ['bool', 'false'],
    }[returns];
    const names = args.map((arg) => snakeCase(arg.name));
    const fn = snakeCase(name);
    const call = `${fn}(${args.map((arg, i) => (arg.type === 'int' ? names[i] : `&${names[i]}`)).join(', ')})`;
    const linesUse = args.some((arg) => arg.type === 'lines') && args.length === 1 ? 'lines' : 'mut lines';
    return file([
        'use std::io::{self, BufRead};',
        '',
        `fn ${fn}(${args.map((arg, i) => `${names[i]}: ${type[arg.type]}`).join(', ')}) -> ${result[0]} {`,
        ...indent([`// ${TODO}`, result[1]]),
        '}',
        '',
        'fn main() {',
        ...indent([
            `let ${linesUse} = io::stdin().lock().lines().map(|line| line.unwrap());`,
            ...args.flatMap((arg, i) => read[arg.type](names[i])),
            ...(returns === 'ints'
                ? [
                      `let answer: Vec<String> = ${call}`,
                      ...indent(['.iter()', '.map(|n| n.to_string())', '.collect();']),
                      'println!("{}", answer.join(" "));',
                  ]
                : [`println!("{}", ${call});`]),
        ]),
        '}',
    ]);
}

function java({ name, args, returns }) {
    const type = { int: 'int', ints: 'int[]', text: 'String', words: 'String[]', lines: 'String[]' };
    const read = {
        int: 'Integer.parseInt(in.nextLine().trim())',
        ints: 'Arrays.stream(in.nextLine().trim().split(" +")).mapToInt(Integer::parseInt).toArray()',
        text: 'in.nextLine()',
        words: 'in.nextLine().trim().split(" +")',
        lines: 'in.tokens().toArray(String[]::new)',
    };
    const result = {
        int: ['int', '0'],
        ints: ['int[]', 'new int[0]'],
        text: ['String', '""'],
        bool: ['boolean', 'false'],
    }[returns];
    const call = `${name}(${args.map((arg) => arg.name).join(', ')})`;
    return file([
        'import java.util.*;',
        ...(returns === 'ints' ? ['import java.util.stream.*;'] : []),
        '',
        'public class Main {',
        ...indent([
            `static ${result[0]} ${name}(${args.map((arg) => `${type[arg.type]} ${arg.name}`).join(', ')}) {`,
            ...indent([`// ${TODO}`, `return ${result[1]};`]),
            '}',
            '',
            'public static void main(String[] args) {',
            ...indent([
                'Scanner in = new Scanner(System.in);',
                ...args.map((arg) => `${type[arg.type]} ${arg.name} = ${read[arg.type]};`),
                ...(returns === 'ints'
                    ? [
                          `int[] answer = ${call};`,
                          'System.out.println(IntStream.of(answer).mapToObj(String::valueOf).collect(Collectors.joining(" ")));',
                      ]
                    : [`System.out.println(${call});`]),
            ]),
            '}',
        ]),
        '}',
    ]);
}

const LANGUAGES = { javascript, python, c, rust, java };

/** @returns the starter code by language. */
function writeStarters(signature) {
    return Object.fromEntries(Object.entries(LANGUAGES).map(([language, write]) => [language, write(signature)]));
}

module.exports = { writeStarters };
