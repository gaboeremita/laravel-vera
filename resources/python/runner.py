"""Runs the programs that an assistant writes, one after another.

Talks to VERA in JSON lines. A line in is a program, with the modules it can
import. Each line out is a tool call, answered with one line in, or the end of
the program. What a program defines stays for the next one, until VERA closes
the connection.
"""

import datetime
import decimal
import importlib
import io
import json
import linecache
import os
import re
import sys
import traceback
from pathlib import Path

import numpy as np
import pandas as pd

FILE_PREFIX = "program_"
MODULES = Path("/tmp/modules")
# What a table brings besides what its source says about it. The program already shows the query.
TABLE_PARTS = {"columns", "rows", "rowCount", "truncated", "sql"}
# A leading zero means a code, such as a postal code, and stays text.
ATTRIBUTE = re.compile(r"\b([A-Za-z_]\w*)\.([A-Za-z_]\w*)")
NAME = re.compile(r"[A-Za-z_]\w*")
NUMBER = re.compile(r"-?(0|[1-9]\d*)(\.\d+)?")

# The program prints to a buffer, so only this file writes to VERA.
to_vera = os.fdopen(os.dup(1), "w", encoding="utf-8")
from_vera = os.fdopen(os.dup(0), "r", encoding="utf-8")

# What the sources say about the tables the current program loaded.
about = []
# What the current program asked its tools for, and how each request went.
requests = []


class ToolError(Exception):
    """What a tool answered instead of a result."""


def send(message):
    to_vera.write(json.dumps(message) + "\n")
    to_vera.flush()


def with_numbers(values):
    """Databases may send numbers as text; a column of them becomes numbers."""
    known = [value for value in values if value is not None]
    if not known or not all(isinstance(value, str) and NUMBER.fullmatch(value) for value in known):
        return values
    to_number = float if any("." in value for value in known) else int
    return [None if value is None else to_number(value) for value in values]


def read_result(text, request):
    """A table as a DataFrame, other JSON as Python values, and anything else as text.

    `request` is the arguments that were asked for, which tell apart two tables with the same columns.
    """
    try:
        data = json.loads(text)
    except ValueError:
        return text
    if not (isinstance(data, dict) and isinstance(data.get("columns"), list) and isinstance(data.get("rows"), list)):
        return data
    if data.get("truncated"):
        total = f" of {data['rowCount']}" if "rowCount" in data else ""
        raise ToolError(
            f"The tool returned only the first {len(data['rows'])}{total} rows. "
            "Total the data in the query. When the table you need really is this long, ask for all of its rows, if the tool lets you say how many to return."
            + (f" {data['note']}" if data.get("note") else "")
        )
    remarks = {key: value for key, value in data.items() if key not in TABLE_PARTS and value is not None}
    remarks = remarks and {"request": request, "columns": ", ".join(data["columns"]), **remarks}
    if remarks and remarks not in about:
        about.append(remarks)
    return pd.DataFrame({column: with_numbers([row[column] for row in data["rows"]]) for column in data["columns"]})


def tool_function(name):
    def call(*positional, **arguments):
        if positional:
            raise TypeError(f"{name}() takes its arguments by name")
        send({"call": name, "arguments": arguments})
        answer = json.loads(from_vera.readline())
        request = {"function": name, "arguments": arguments}
        requests.append(request)
        try:
            if "error" in answer:
                raise ToolError(answer["error"])
            result = read_result(answer["result"], arguments)
        except ToolError as error:
            request["error"] = str(error)
            raise
        if isinstance(result, pd.DataFrame):
            request["rows"] = len(result)
        return result

    call.__name__ = name
    return call


def to_json(value):
    if isinstance(value, np.generic):
        return plain(value.item())
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (datetime.date, datetime.datetime)):
        return value.isoformat()
    if isinstance(value, np.ndarray):
        return plain(value.tolist())
    if isinstance(value, (set, frozenset)):
        return plain(list(value))
    if isinstance(value, (pd.DataFrame, pd.Series)):
        return table(value)
    return str(value)


def plain(value):
    """The value with its blanks as null, which JSON has no other way to write."""
    if isinstance(value, dict):
        return {str(key): plain(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [plain(item) for item in value]
    if value is pd.NaT or value is pd.NA:
        return None
    if isinstance(value, (float, np.floating)) and not np.isfinite(value):
        return None
    return value


def table(data):
    frame = data.to_frame() if isinstance(data, pd.Series) else data
    has_labels = any(name is not None for name in frame.index.names) or not pd.api.types.is_integer_dtype(frame.index.dtype)
    frame = frame.reset_index() if has_labels else frame
    columns = ["_".join(str(part) for part in name if part != "") if isinstance(name, tuple) else str(name) for name in frame.columns]
    if len(set(columns)) < len(columns):
        raise ValueError(f"The table in result has repeated column names: {', '.join(columns)}")
    rows = [dict(zip(columns, row)) for row in frame.itertuples(index=False, name=None)]
    return {"columns": columns, "rows": plain(rows)}


def as_table(result):
    """The result as a DataFrame when the program wrote its table another way, such as a list of rows."""
    if isinstance(result, dict) and set(result) == {"columns", "rows"}:
        return pd.DataFrame(result["rows"], columns=result["columns"])
    if isinstance(result, list) and result and all(isinstance(row, dict) for row in result):
        return pd.DataFrame(result)
    return result


def column_hints(line, names):
    """How to write the columns of a line whose name pandas gives to something of its own, such as product."""
    return [
        f'{name}.{column} is not the column, because pandas uses that name itself. Write {name}["{column}"].'
        for name, column in dict.fromkeys(ATTRIBUTE.findall(line))
        if isinstance(names.get(name), pd.DataFrame) and column in names[name].columns and hasattr(pd.DataFrame, column)
    ]


def failure_of(error, names):
    """The error with the lines of the programs that led to it, and how to correct them when that is known."""
    if isinstance(error, SyntaxError):
        return "".join(traceback.format_exception_only(error)).strip()
    frames = [frame for frame in traceback.extract_tb(error.__traceback__) if frame.filename.startswith(FILE_PREFIX)]
    message = "".join(traceback.format_list(frames) + traceback.format_exception_only(error)).strip()
    return "\n".join([message, *(column_hints(frames[-1].line, names) if frames else [])])


def add_modules(modules):
    """Makes the files importable, each by its path."""
    for path, text in modules.items():
        file = MODULES / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf-8")
    # Python remembers which modules it didn't find.
    importlib.invalidate_caches()


def tables_in(names):
    return {name: value for name, value in names.items() if isinstance(value, pd.DataFrame) and name != "result"}


def described(name, table):
    index = [str(label) for label in table.index.names if label is not None]
    # A column named 1111 answers to the number, and the text "1111" finds nothing.
    kinds = sorted({type(column).__name__ for column in table.columns if not isinstance(column, (str, tuple))})
    return "".join([
        f"{name}: {len(table)} rows, columns {', '.join(map(str, table.columns))}",
        f" (their names are {', '.join(kinds)})" if kinds else "",
        f", index {', '.join(index)}" if index else "",
    ])


def what_changed(names, earlier, ready, code, has_failed):
    """The tables that a program made or changed, and all the ones it used when it failed.

    Gives back the names it took from the libraries and functions that are ready for it.
    """
    taken = [name for name, value in ready.items() if names.get(name) is not value]
    names.update(ready)
    used = set(NAME.findall(code)) if has_failed else set()
    lines = [
        described(name, table)
        for name, table in tables_in(names).items()
        if name in used or name not in earlier or earlier[name] != (id(table), list(table.columns), len(table))
    ]
    return "\n".join(lines + [f"{name} is what it was at the start again, because programs need it. Give your own value another name." for name in taken])


def run(code, file_name, names, ready):
    names.update(ready)
    earlier_tables = tables_in(names)
    earlier = {name: (id(table), list(table.columns), len(table)) for name, table in earlier_tables.items()}
    printed = sys.stdout = sys.stderr = io.StringIO()
    linecache.cache[file_name] = (len(code), None, code.splitlines(keepends=True), file_name)
    names.pop("result", None)
    about.clear()
    requests.clear()
    try:
        exec(compile(code, file_name, "exec"), names)
        result = as_table(names.get("result"))
        value = table(result) if isinstance(result, (pd.DataFrame, pd.Series)) else plain(result)
        ending = {"result": None if value is None else json.dumps(value, default=to_json, ensure_ascii=False)}
    except (Exception, SystemExit) as error:
        ending = {"error": failure_of(error, names)}
    return {**ending, "printed": printed.getvalue(), "tables": what_changed(names, earlier, ready, code, "error" in ending), "about": about, "requests": requests}


sys.path.insert(0, str(MODULES))
sys.stdin = io.StringIO()
pd.set_option("display.max_rows", None, "display.max_columns", None, "display.width", None)
names = {"__name__": "__main__"}
ready = {"pd": pd, "np": np, "ToolError": ToolError}

for number, line in enumerate(iter(from_vera.readline, ""), start=1):
    program = json.loads(line)
    add_modules(program["modules"])
    ready.update({name: tool_function(name) for name in program["functions"]})
    send({"end": run(program["code"], f"{FILE_PREFIX}{number}.py", names, ready)})
