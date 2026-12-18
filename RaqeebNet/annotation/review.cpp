// Review the tweets the LLM was not sure about, one by one, and save your answer.

#include <windows.h>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

using namespace std;

const string INPUT_FILE = "annotation/output/round_six/annotations.csv";
const string OUTPUT_FILE = "annotation/output/final/annotations.csv";
const string HTML_FILE = "annotation/output/final/current.html";

const vector<string> CLASSES = {
    "insult",
    "blasphemy",
    "ritual_mockery",
    "obscenity",
    "haram_promotion",
    "hate_incitement",
    "clean",
};

const vector<string> REVIEW_CLASSES = {
    "hate_incitement",
    "obscenity",
    "ritual_mockery",
    "blasphemy",
    "haram_promotion",
};

vector<vector<string>> read_csv(const string &path)
{
    ifstream file(path, ios::binary);
    stringstream buffer;
    buffer << file.rdbuf();
    string text = buffer.str();

    if (text.size() >= 3 && text.substr(0, 3) == "\xEF\xBB\xBF")
    {
        text = text.substr(3);
    }

    vector<vector<string>> rows;
    vector<string> row;
    string field;
    bool in_quotes = false;

    for (size_t i = 0; i < text.size(); i++)
    {
        char c = text[i];
        if (in_quotes)
        {
            if (c == '"' && i + 1 < text.size() && text[i + 1] == '"')
            {
                field += '"';
                i++;
            }
            else if (c == '"')
            {
                in_quotes = false;
            }
            else
            {
                field += c;
            }
        }
        else
        {
            if (c == '"')
            {
                in_quotes = true;
            }
            else if (c == ',')
            {
                row.push_back(field);
                field = "";
            }
            else if (c == '\n')
            {
                row.push_back(field);
                rows.push_back(row);
                row.clear();
                field = "";
            }
            else if (c != '\r')
            {
                field += c;
            }
        }
    }
    if (!field.empty() || !row.empty())
    {
        row.push_back(field);
        rows.push_back(row);
    }
    return rows;
}

string csv_field(const string &value)
{
    string result = "\"";
    for (char c : value)
    {
        if (c == '"')
            result += "\"\"";
        else
            result += c;
    }
    return result + "\"";
}

void write_csv(const string &path, const vector<vector<string>> &rows)
{
    filesystem::create_directories(filesystem::path(path).parent_path());
    ofstream file(path, ios::binary);
    file << "\xEF\xBB\xBF"; // UTF-8 BOM, so pandas (utf-8-sig) and Excel read the Arabic correctly
    for (const vector<string> &row : rows)
    {
        for (size_t i = 0; i < row.size(); i++)
        {
            if (i > 0)
                file << ",";
            file << csv_field(row[i]);
        }
        file << "\r\n";
    }
}

int find_column(const vector<string> &header, const string &name)
{
    for (size_t i = 0; i < header.size(); i++)
    {
        if (header[i] == name)
        {
            return i;
        }
    }
    cout << "Column not found: " << name << endl;
    exit(1);
}

vector<string> split_labels(const string &labels)
{
    vector<string> result;
    string part;
    stringstream ss(labels);

    while (getline(ss, part, '|'))
    {
        if (!part.empty())
        {
            result.push_back(part);
        }
    }
    return result;
}

bool contains(const vector<string> &list, const string &value)
{
    for (const string &item : list)
    {
        if (item == value)
        {
            return true;
        }
    }
    return false;
}

bool needs_review(const string &llm_labels)
{
    for (const string &label : split_labels(llm_labels))
    {
        if (contains(REVIEW_CLASSES, label))
        {
            return true;
        }
    }
    return false;
}

string replace_all(string text, const string &from, const string &to)
{
    size_t pos = 0;
    while ((pos = text.find(from, pos)) != string::npos)
    {
        text.replace(pos, from.size(), to);
        pos += to.size();
    }
    return text;
}

string parse_choice(const string &input)
{
    vector<string> labels;
    for (char c : input)
    {
        if (c == ' ' || c == ',')
        {
            continue;
        }
        if (c < '0' || c > '6')
        {
            return "";
        }
        string label = CLASSES[c - '0'];
        if (!contains(labels, label))
        {
            labels.push_back(label);
        }
    }
    if (labels.empty())
    {
        return "";
    }
    if (contains(labels, "clean") && labels.size() > 1)
    {
        return "";
    }

    string result;

    for (size_t i = 0; i < labels.size(); i++)
    {
        if (i > 0)
        {
            result += "|";
        }
        result += labels[i];
    }
    return result;
}

string html_escape(const string &text)
{
    string result;
    for (char c : text)
    {
        if (c == '&')
        {
            result += "&amp;";
        }
        else if (c == '<')
        {
            result += "&lt;";
        }
        else if (c == '>')
        {
            result += "&gt;";
        }
        else if (c == '"')
        {
            result += "&quot;";
        }
        else
        {
            result += c;
        }
    }
    return result;
}

void write_html(int position, int total, const string &text, const string &llm_labels, const string &reason, const string &hate_target, const string &curse_words)
{
    filesystem::create_directories(filesystem::path(HTML_FILE).parent_path());
    ofstream file(HTML_FILE, ios::binary);

    string tweet = replace_all(html_escape(text), "&lt;LF&gt;", "<br>");

    file << "<!DOCTYPE html>\n<html lang=\"ar\">\n<head>\n<meta charset=\"utf-8\">\n"
         << "<meta http-equiv=\"refresh\" content=\"1\">\n"
         << "<title>Review " << position << "/" << total << "</title>\n"
         << "<style>\n"
         << "body { font-family: Tahoma, Arial, sans-serif; background: #f4f4f4; margin: 40px; }\n"
         << ".card { background: white; border-radius: 10px; padding: 30px; max-width: 900px; margin: auto; }\n"
         << ".count { color: #888; }\n"
         << ".tweet { direction: rtl; text-align: right; font-size: 28px; line-height: 1.7; margin: 20px 0; }\n"
         << ".info { direction: ltr; font-size: 16px; line-height: 1.9; border-top: 1px solid #ddd; padding-top: 15px; }\n"
         << ".rtl { direction: rtl; unicode-bidi: embed; }\n"
         << "</style>\n</head>\n<body>\n<div class=\"card\">\n"
         << "<div class=\"count\">" << position << " / " << total << "</div>\n"
         << "<div class=\"tweet\">" << tweet << "</div>\n"
         << "<div class=\"info\">\n"
         << "<b>LLM labels:</b> " << html_escape(llm_labels) << "<br>\n"
         << "<b>Reason:</b> <span class=\"rtl\">" << html_escape(reason) << "</span><br>\n"
         << "<b>Hate target:</b> " << html_escape(hate_target) << "<br>\n"
         << "<b>Curse words:</b> <span class=\"rtl\">" << html_escape(curse_words) << "</span><br>\n"
         << "<b>Classes:</b> 0=insult &nbsp; 1=blasphemy &nbsp; 2=ritual_mockery &nbsp; 3=obscenity &nbsp; "
         << "4=haram_promotion &nbsp; 5=hate_incitement &nbsp; 6=clean\n"
         << "</div>\n</div>\n</body>\n</html>\n";
}

void print_menu()
{
    cout << "  Classes: ";
    for (size_t i = 0; i < CLASSES.size(); i++)
    {
        cout << i << "=" << CLASSES[i] << "  ";
    }
    cout << endl;
    cout << "  Enter = keep the LLM labels | numbers (like 05) = new labels | u = undo | s = skip | q = quit" << endl;
}

int main()
{
    SetConsoleOutputCP(CP_UTF8);
    SetConsoleCP(CP_UTF8);

    string start_file = filesystem::exists(OUTPUT_FILE) ? OUTPUT_FILE : INPUT_FILE;
    if (!filesystem::exists(start_file))
    {
        cout << "File not found: " << start_file << endl;
        cout << "Run this program from the RaqeebNet folder." << endl;
        return 1;
    }
    cout << "Reading " << start_file << endl;

    vector<vector<string>> rows = read_csv(start_file);
    vector<string> header = rows[0];
    int text_col = find_column(header, "text");
    int llm_col = find_column(header, "llm_labels");
    int reason_col = find_column(header, "reason");
    int target_col = find_column(header, "hate_target");
    int curse_col = find_column(header, "curse_words");
    int reviewed_col = find_column(header, "reviewed_labels");
    vector<int> todo;
    int already_done = 0;

    for (size_t i = 1; i < rows.size(); i++)
    {
        if (!needs_review(rows[i][llm_col]))
        {
            continue;
        }
        todo.push_back(i);
        if (!rows[i][reviewed_col].empty())
        {
            already_done++;
        }
    }
    cout << "Tweets to review: " << todo.size() << " | already reviewed: " << already_done << endl;
    cout << "Open this page in your browser to read the tweets: " << filesystem::absolute(HTML_FILE).string() << endl;

    bool page_opened = false;

    int pos = 0;
    vector<int> history;

    while (pos < (int)todo.size())
    {
        vector<string> &row = rows[todo[pos]];
        if (!row[reviewed_col].empty())
        {
            pos++;
            continue;
        }

        cout << endl
             << "==================== [" << pos + 1 << "/" << todo.size() << "] ====================" << endl;
        write_html(pos + 1, todo.size(), row[text_col], row[llm_col], row[reason_col], row[target_col], row[curse_col]);
        if (!page_opened)
        {
            ShellExecuteA(NULL, "open", filesystem::absolute(HTML_FILE).string().c_str(), NULL, NULL, SW_SHOWNORMAL);
            page_opened = true;
        }

        cout << replace_all(row[text_col], "<LF>", "\n") << endl;
        cout << "--------------------" << endl;
        cout << "  LLM labels : " << row[llm_col] << endl;
        cout << "  Reason     : " << row[reason_col] << endl;
        cout << "  Hate target: " << row[target_col] << "   Curse words: " << row[curse_col] << endl;
        print_menu();
        cout << "> ";

        string input;
        if (!getline(cin, input))
        {
            break;
        }
        if (input == "q")
        {
            break;
        }
        else if (input == "s")
        {
            pos++;
            continue;
        }
        else if (input == "u")
        {
            if (history.empty())
            {
                cout << "Nothing to undo." << endl;
                continue;
            }
            pos = history.back();
            history.pop_back();
            rows[todo[pos]][reviewed_col] = "";
            write_csv(OUTPUT_FILE, rows);
            continue;
        }

        string labels = input.empty() ? row[llm_col] : parse_choice(input);
        if (labels.empty())
        {
            cout << "Not valid. Type numbers 0-6 (clean = 6 is only alone), or Enter, u, s, q." << endl;
            continue;
        }

        row[reviewed_col] = labels;
        history.push_back(pos);
        write_csv(OUTPUT_FILE, rows);
        cout << "  Saved: " << labels << endl;
        pos++;
    }

    write_csv(OUTPUT_FILE, rows);
    cout << "\nSaved to " << OUTPUT_FILE << endl;
    return 0;
}