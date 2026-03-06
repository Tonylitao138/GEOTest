import os
import re

directory = r'f:\GEOTest\apps\web\src\app\(admin)'

def process_directory(directory):
    for root, dirs, files in os.walk(directory):
        for file in files:
            if file.endswith('.tsx') or file.endswith('.ts'):
                filepath = os.path.join(root, file)
                with open(filepath, 'r', encoding='utf-8') as f:
                    content = f.read()
                
                new_content = content
                
                # Replace unintended text-background that hides text with text-foreground
                new_content = re.sub(r'text-background(?!/| text-foreground)', r'text-foreground', new_content)
                new_content = new_content.replace('bg-foreground text-foreground text-foreground', 'bg-foreground text-background')
                new_content = new_content.replace('bg-foreground text-background text-foreground', 'bg-foreground text-background')
                new_content = new_content.replace('bg-amber-600 hover:bg-muted0 text-foreground', 'bg-amber-600 hover:bg-amber-700 text-background')
                new_content = new_content.replace('bg-foreground text-foreground/50', 'bg-foreground/50')
                new_content = new_content.replace('bg-foreground text-foreground/80', 'bg-foreground/80')
                
                new_content = new_content.replace('text-foreground text-foreground', 'text-background')
                new_content = new_content.replace('text-muted-foreground/60 focus:outline-none', 'text-foreground focus:outline-none')
                
                if new_content != content:
                    with open(filepath, 'w', encoding='utf-8') as f:
                        f.write(new_content)
                    print(f'Updated {filepath}')

process_directory(directory)
