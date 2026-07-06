import json
import copy
import os
from docx import Document
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from lxml import etree

SRC = '/Users/meigui99/Downloads/第一版毕业论文.docx'
DST = '/Users/meigui99/Downloads/第一版毕业论文_修改版.docx'
SPEC_DIR = '/Users/meigui99/Desktop/data-security-platform/.trae/specs/revise-thesis'

doc = Document(SRC)

all_paras = list(doc.paragraphs)

chapter_starts = {}
for i, p in enumerate(all_paras):
    if p.style.name == 'Heading 1':
        chapter_starts[p.text.strip()] = i

print("章节起始索引:", chapter_starts)

ch1_start = chapter_starts.get('第一章 绪论', -1)
ch2_start = chapter_starts.get('第二章 关键技术与开发环境', -1)
ch3_start = chapter_starts.get('第三章 系统需求分析', -1)
ch4_start = chapter_starts.get('第四章 系统总体设计', -1)
ch4_alt = chapter_starts.get('第四章 系统设计', -1)
ch5_start = chapter_starts.get('第五章 系统详细设计与实现', -1)
ch6_start = chapter_starts.get('第六章 系统测试', -1)
ch6_alt = chapter_starts.get('第六章 系统测试与验证', -1)
ch7_start = chapter_starts.get('第七章 总结与展望', -1)

if ch4_start == -1:
    ch4_start = ch4_alt
if ch6_start == -1:
    ch6_start = ch6_alt

chapter_ranges = {
    'ch1': (ch1_start, ch2_start),
    'ch2': (ch2_start, ch3_start),
    'ch3': (ch3_start, ch4_start),
    'ch4': (ch4_start, ch5_start),
    'ch5': (ch5_start, ch6_start),
    'ch6': (ch6_start, ch7_start),
    'ch7': (ch7_start, len(all_paras)),
}

ref_start = None
for i, p in enumerate(all_paras):
    if p.text.strip() == '参考文献：' or p.text.strip() == '参考文献':
        ref_start = i
        break

if ref_start and ref_start < chapter_ranges['ch7'][1]:
    chapter_ranges['ch7'] = (ch7_start, ref_start)

print("章节范围:", {k: v for k, v in chapter_ranges.items()})

json_files = {
    'ch1': 'ch1_ch2.json',
    'ch2': 'ch1_ch2.json',
    'ch3': 'ch3_ch4.json',
    'ch4': 'ch3_ch4.json',
    'ch5': 'ch5.json',
    'ch6': 'ch6_ch7.json',
    'ch7': 'ch6_ch7.json',
}

chapter_headings = {
    'ch1': '第一章 绪论',
    'ch2': '第二章 关键技术与开发环境',
    'ch3': '第三章 系统需求分析',
    'ch4': '第四章 系统总体设计',
    'ch5': '第五章 系统详细设计与实现',
    'ch6': '第六章 系统测试',
    'ch7': '第七章 总结与展望',
}

def load_chapter_data(ch_key):
    fname = json_files[ch_key]
    with open(os.path.join(SPEC_DIR, fname), 'r', encoding='utf-8') as f:
        all_data = json.load(f)
    target_heading = chapter_headings[ch_key]
    result = []
    capture = False
    for item in all_data:
        if item['style'] == 'Heading 1':
            if capture:
                break
            if target_heading in item['text'] or item['text'] in target_heading:
                capture = True
                result.append(item)
            continue
        if capture:
            result.append(item)
    return result

def get_style_from_doc(style_name):
    try:
        return doc.styles[style_name]
    except KeyError:
        return doc.styles['Normal']

def clear_paragraph(para):
    for run in para.runs:
        run.text = ''
    for child in list(para._element):
        if child.tag.endswith('}r'):
            para._element.remove(child)

def set_paragraph_text(para, text):
    for run in para.runs:
        run.text = ''
    for child in list(para._element):
        if child.tag.endswith('}r'):
            para._element.remove(child)
    run = para.add_run(text)
    return run

def copy_run_format(src_run, dst_run):
    if src_run.font.name:
        dst_run.font.name = src_run.font.name
    if src_run.font.size:
        dst_run.font.size = src_run.font.size
    if src_run.font.bold is not None:
        dst_run.font.bold = src_run.font.bold
    if src_run.font.color and src_run.font.color.rgb:
        dst_run.font.color.rgb = src_run.font.color.rgb
    rPr = src_run._element.find(qn('w:rPr'))
    if rPr is not None:
        new_rPr = copy.deepcopy(rPr)
        existing = dst_run._element.find(qn('w:rPr'))
        if existing is not None:
            dst_run._element.remove(existing)
        dst_run._element.insert(0, new_rPr)

def delete_paragraph(para):
    p = para._element
    p.getparent().remove(p)

def insert_paragraph_after(para, text, style_name):
    new_p = OxmlElement('w:p')
    pPr = OxmlElement('w:pPr')
    pStyle = OxmlElement('w:pStyle')
    style = get_style_from_doc(style_name)
    pStyle.set(qn('w:val'), style.style_id)
    pPr.append(pStyle)
    new_p.append(pPr)
    run_elem = OxmlElement('w:r')
    t_elem = OxmlElement('w:t')
    t_elem.text = text
    t_elem.set(qn('xml:space'), 'preserve')
    run_elem.append(t_elem)
    new_p.append(run_elem)
    para._element.addnext(new_p)
    return doc.paragraphs[doc.paragraphs.index(para) + 1] if False else None

chapters_to_replace = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7']

all_replacement_data = {}
for ch_key in chapters_to_replace:
    data = load_chapter_data(ch_key)
    all_replacement_data[ch_key] = data
    print(f"  {ch_key}: {len(data)}段")

for ch_key in chapters_to_replace:
    start_idx, end_idx = chapter_ranges[ch_key]
    if start_idx == -1:
        print(f"警告: 找不到章节 {ch_key} 的起始位置，跳过")
        continue
    
    data = all_replacement_data[ch_key]
    
    original_paras = all_paras[start_idx:end_idx]
    
    first_para = original_paras[0]
    ref_run = None
    for run in first_para.runs:
        if run.text.strip():
            ref_run = run
            break
    
    for i, orig_para in enumerate(original_paras):
        if i < len(data):
            new_style = data[i]['style']
            new_text = data[i]['text']
            
            orig_para.style = get_style_from_doc(new_style)
            
            if orig_para.runs:
                first_run = orig_para.runs[0]
                set_paragraph_text(orig_para, new_text)
                if ref_run and orig_para.runs:
                    copy_run_format(ref_run, orig_para.runs[0])
            else:
                set_paragraph_text(orig_para, new_text)
        else:
            clear_paragraph(orig_para)
            p = orig_para._element
            p.getparent().remove(p)
    
    if len(data) > len(original_paras):
        last_para = original_paras[-1]
        for j in range(len(original_paras), len(data)):
            new_style = data[j]['style']
            new_text = data[j]['text']
            
            new_p_elem = OxmlElement('w:p')
            pPr = OxmlElement('w:pPr')
            pStyle = OxmlElement('w:pStyle')
            style = get_style_from_doc(new_style)
            pStyle.set(qn('w:val'), style.style_id)
            pPr.append(pStyle)
            new_p_elem.append(pPr)
            
            run_elem = OxmlElement('w:r')
            if ref_run:
                rPr = ref_run._element.find(qn('w:rPr'))
                if rPr is not None:
                    new_rPr = copy.deepcopy(rPr)
                    run_elem.insert(0, new_rPr)
            
            t_elem = OxmlElement('w:t')
            t_elem.text = new_text
            t_elem.set(qn('xml:space'), 'preserve')
            run_elem.append(t_elem)
            new_p_elem.append(run_elem)
            
            last_para._element.addnext(new_p_elem)
            last_para = type('obj', (object,), {'_element': new_p_elem})()

doc.save(DST)

new_doc = Document(DST)
total_chars = 0
chapter_chars = {}
current_chapter = None
for para in new_doc.paragraphs:
    if para.style.name == 'Heading 1':
        current_chapter = para.text
        chapter_chars[current_chapter] = 0
    elif current_chapter:
        chapter_chars[current_chapter] += len(para.text)
    total_chars += len(para.text)

print("\n=== 修改后论文统计 ===")
for ch, count in chapter_chars.items():
    print(f"  {ch}: {count} 字符")
print(f"  正文总字符数: {sum(chapter_chars.values())}")
print(f"  全文总字符数: {total_chars}")

h3_count = 0
for para in new_doc.paragraphs:
    if para.style.name == 'Heading 3':
        h3_count += 1
        print(f"  残留H3: {para.text[:50]}")
print(f"  残留Heading 3数量: {h3_count}")

print(f"\n修改后的文件已保存到: {DST}")
